package com.example.triage.similarity;

import com.example.triage.ai.EmbeddingService;
import java.util.Arrays;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("api")
public class TicketSearch {
    private static final Logger log = LoggerFactory.getLogger(TicketSearch.class);
    private final JdbcClient jdbc;
    private final EmbeddingService embeddings;
    private final double similarThreshold;

    TicketSearch(JdbcClient jdbc, EmbeddingService embeddings, @Value("${triage.similar-threshold}") double similarThreshold) {
        this.jdbc = jdbc;
        this.embeddings = embeddings;
        this.similarThreshold = similarThreshold;
    }

    List<Result> semantic(String query, int limit) {
        String vector;
        try {
            vector = Arrays.toString(embeddings.embedQuery(query.strip()));
        } catch (RuntimeException unavailable) {
            log.warn("Semantic query embedding failed: {}", unavailable.getClass().getSimpleName());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Semantic search is temporarily unavailable. Try keyword search.");
        }
        return jdbc.sql("""
                SELECT t.id AS ticket_id, t.title, left(t.description, 240) AS excerpt,
                       t.status, c.name AS category, 1 - (e.embedding <=> CAST(:vector AS vector)) AS score
                FROM ticket_embeddings e JOIN tickets t ON t.id = e.ticket_id
                LEFT JOIN categories c ON c.id = t.category_id
                WHERE e.model = :model
                ORDER BY score DESC, t.id
                LIMIT :limit
                """).param("vector", vector).param("model", embeddings.modelName()).param("limit", limit)
                .query(Result.class).list();
    }

    List<Result> keyword(String query, int limit) {
        return jdbc.sql("""
                SELECT t.id AS ticket_id, t.title, left(t.description, 240) AS excerpt,
                       t.status, c.name AS category, ts_rank_cd(document, terms) AS score
                FROM tickets t LEFT JOIN categories c ON c.id = t.category_id
                CROSS JOIN LATERAL (SELECT to_tsvector('english', t.title || ' ' || t.description) AS document) doc
                CROSS JOIN (SELECT websearch_to_tsquery('english', :query) AS terms) q
                WHERE document @@ terms
                ORDER BY score DESC, t.id
                LIMIT :limit
                """).param("query", query.strip()).param("limit", limit).query(Result.class).list();
    }

    Progress progress() {
        return jdbc.sql("""
                SELECT count(*) AS total, count(e.ticket_id) AS indexed
                FROM tickets t LEFT JOIN ticket_embeddings e ON e.ticket_id = t.id AND e.model = :model
                """).param("model", embeddings.modelName()).query(Progress.class).single();
    }

    public List<Similar> similar(long id) {
        return jdbc.sql("""
                SELECT t.id AS ticket_id, t.title, s.score, s.kind, t.status,
                       left(t.resolution_notes, 240) AS resolution_snippet
                FROM ticket_similarities s JOIN tickets t ON t.id = s.similar_ticket_id
                JOIN ticket_embeddings origin ON origin.ticket_id = s.ticket_id
                JOIN ticket_embeddings neighbor ON neighbor.ticket_id = s.similar_ticket_id
                WHERE s.ticket_id = :id AND origin.model = :model AND neighbor.model = :model AND NOT s.dismissed
                ORDER BY s.score DESC, t.id
                """).param("id", id).param("model", embeddings.modelName()).query(Similar.class).list();
    }

    public List<Resolution> resolutions(long id) {
        return jdbc.sql("""
                SELECT from_ticket_id, title, score, notes
                FROM (
                    SELECT DISTINCT ON (btrim(t.resolution_notes))
                           t.id AS from_ticket_id, t.title, 1 - (e.embedding <=> origin.embedding) AS score,
                           t.resolution_notes AS notes
                    FROM ticket_embeddings origin JOIN ticket_embeddings e ON e.model = origin.model
                    JOIN tickets t ON t.id = e.ticket_id
                    WHERE origin.ticket_id = :id AND origin.model = :model AND t.id <> :id
                      AND t.status IN ('RESOLVED', 'CLOSED') AND btrim(t.resolution_notes) <> ''
                      AND 1 - (e.embedding <=> origin.embedding) >= :similar
                    ORDER BY btrim(t.resolution_notes), score DESC, t.id
                ) best
                ORDER BY score DESC, from_ticket_id
                LIMIT 3
                """).param("id", id).param("model", embeddings.modelName()).param("similar", similarThreshold)
                .query(Resolution.class).list();
    }

    public record Result(long ticketId, String title, String excerpt, String status, String category, double score) {}
    public record Progress(long total, long indexed) {}
    public record Similar(long ticketId, String title, double score, String kind, String status, String resolutionSnippet) {}
    public record Resolution(long fromTicketId, String title, double score, String notes) {}
}
