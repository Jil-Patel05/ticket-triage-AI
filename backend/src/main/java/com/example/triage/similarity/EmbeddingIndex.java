package com.example.triage.similarity;

import com.example.triage.ai.EmbeddingService;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class EmbeddingIndex {
    private final JdbcClient jdbc;
    private final String model;
    private final double similarThreshold;
    private final double duplicateThreshold;

    public EmbeddingIndex(JdbcClient jdbc, EmbeddingService embeddings,
                          @Value("${triage.similar-threshold}") double similarThreshold,
                          @Value("${triage.duplicate-threshold}") double duplicateThreshold) {
        if (!(similarThreshold >= 0 && duplicateThreshold >= similarThreshold && duplicateThreshold <= 1)) {
            throw new IllegalArgumentException("Similarity thresholds must satisfy 0 <= similar <= duplicate <= 1");
        }
        this.jdbc = jdbc;
        this.model = embeddings.modelName();
        this.similarThreshold = similarThreshold;
        this.duplicateThreshold = duplicateThreshold;
    }

    public List<Long> missingTicketIds() {
        return jdbc.sql("""
                SELECT t.id FROM tickets t
                WHERE NOT EXISTS (SELECT 1 FROM ticket_embeddings e WHERE e.ticket_id = t.id AND e.model = :model)
                ORDER BY t.id
                """).param("model", model).query(Long.class).list();
    }

    public Optional<Document> pendingDocument(long ticketId) {
        return jdbc.sql("""
                SELECT t.id, t.title, t.description FROM tickets t
                WHERE t.id = :id AND NOT EXISTS (
                    SELECT 1 FROM ticket_embeddings e WHERE e.ticket_id = t.id AND e.model = :model
                )
                """).param("id", ticketId).param("model", model).query(Document.class).optional();
    }

    public Optional<String> vector(long ticketId) {
        return jdbc.sql("SELECT embedding::text FROM ticket_embeddings WHERE ticket_id=:id AND model=:model")
                .param("id", ticketId).param("model", model).query(String.class).optional();
    }

    @Transactional
    public void refreshLinks() {
        lockForWrite();
        // Reuse stored vectors so threshold changes take effect on startup without calling Ollama again.
        jdbc.sql("""
                WITH expected AS MATERIALIZED (
                    SELECT target.ticket_id, near.ticket_id AS similar_ticket_id, near.score,
                           CASE WHEN near.score >= :duplicate THEN 'DUPLICATE' ELSE 'SIMILAR' END AS kind
                    FROM ticket_embeddings target
                    CROSS JOIN LATERAL (
                        SELECT e.ticket_id, 1 - (e.embedding <=> target.embedding) AS score
                        FROM ticket_embeddings e
                        WHERE e.model = target.model AND e.ticket_id <> target.ticket_id
                          AND 1 - (e.embedding <=> target.embedding) >= :similar
                        ORDER BY (1 - (e.embedding <=> target.embedding))::numeric(5,4) DESC, e.ticket_id
                        LIMIT 5
                    ) near
                    WHERE target.model = :model
                ), obsolete AS (
                    DELETE FROM ticket_similarities s USING ticket_embeddings target
                    WHERE target.ticket_id = s.ticket_id AND target.model = :model
                      AND NOT EXISTS (
                          SELECT 1 FROM expected e
                          WHERE e.ticket_id = s.ticket_id AND e.similar_ticket_id = s.similar_ticket_id
                      )
                )
                INSERT INTO ticket_similarities (ticket_id, similar_ticket_id, score, kind)
                SELECT ticket_id, similar_ticket_id, score, kind FROM expected
                ON CONFLICT (ticket_id, similar_ticket_id) DO UPDATE SET score = excluded.score, kind = excluded.kind
                WHERE ticket_similarities.score <> excluded.score OR ticket_similarities.kind <> excluded.kind
                """).param("model", model).param("similar", similarThreshold).param("duplicate", duplicateThreshold).update();
    }

    // Serialize the short index writes so two consumers cannot prune the same neighbor list concurrently.
    public void lockForWrite() {
        jdbc.sql("SELECT pg_advisory_xact_lock(471021)").query((row, index) -> true).single();
    }

    @Transactional
    public void storeIfCurrent(Document document, float[] vector) {
        lockForWrite();
        // Inference runs without a database transaction. Discard results for tickets edited or deleted meanwhile.
        if (pendingDocument(document.id()).filter(document::equals).isEmpty()) return;
        invalidate(document.id());
        jdbc.sql("""
                INSERT INTO ticket_embeddings (ticket_id, embedding, model)
                VALUES (:id, CAST(:vector AS vector), :model)
                """).param("id", document.id()).param("vector", Arrays.toString(vector)).param("model", model).update();
        linkNeighbors(document.id());
    }

    // The caller holds the index lock and the transaction while changing or deleting the ticket.
    public void invalidate(long id) {
        int removed = jdbc.sql("DELETE FROM ticket_embeddings WHERE ticket_id = :id").param("id", id).update();
        if (removed == 0) return;

        var affected = jdbc.sql("""
                DELETE FROM ticket_similarities WHERE ticket_id = :id OR similar_ticket_id = :id
                RETURNING ticket_id
                """).param("id", id).query(Long.class).list().stream().filter(ticketId -> ticketId != id).distinct().toList();
        if (affected.isEmpty()) return;

        // Refill only the lists that lost a neighbor. The other stored lists are still valid.
        jdbc.sql("""
                INSERT INTO ticket_similarities (ticket_id, similar_ticket_id, score, kind)
                SELECT target.ticket_id, near.ticket_id, near.score,
                       CASE WHEN near.score >= :duplicate THEN 'DUPLICATE' ELSE 'SIMILAR' END
                FROM ticket_embeddings target
                CROSS JOIN LATERAL (
                    SELECT e.ticket_id, 1 - (e.embedding <=> target.embedding) AS score
                    FROM ticket_embeddings e
                    WHERE e.ticket_id <> target.ticket_id AND e.model = target.model
                      AND 1 - (e.embedding <=> target.embedding) >= :similar
                    ORDER BY (1 - (e.embedding <=> target.embedding))::numeric(5,4) DESC, e.ticket_id
                    LIMIT 5
                ) near
                WHERE target.ticket_id IN (:affected)
                ON CONFLICT (ticket_id, similar_ticket_id) DO NOTHING
                """).param("affected", affected).param("similar", similarThreshold).param("duplicate", duplicateThreshold).update();
    }

    private void linkNeighbors(long id) {
        // Cosine distance is symmetric. A newly indexed ticket can enter an existing ticket's top five as well.
        jdbc.sql("""
                WITH matches AS MATERIALIZED (
                    SELECT other.ticket_id, 1 - (other.embedding <=> target.embedding) AS score
                    FROM ticket_embeddings target JOIN ticket_embeddings other ON other.model = target.model
                    WHERE target.ticket_id = :id AND other.ticket_id <> :id
                ), candidates AS (
                    SELECT :id AS ticket_id, ticket_id AS similar_ticket_id, score FROM matches WHERE score >= :similar
                    UNION ALL
                    SELECT ticket_id, :id, score FROM matches WHERE score >= :similar
                )
                INSERT INTO ticket_similarities (ticket_id, similar_ticket_id, score, kind)
                SELECT ticket_id, similar_ticket_id, score,
                       CASE WHEN score >= :duplicate THEN 'DUPLICATE' ELSE 'SIMILAR' END
                FROM candidates
                """).param("id", id).param("similar", similarThreshold).param("duplicate", duplicateThreshold).update();
        jdbc.sql("""
                WITH ranked AS (
                    SELECT ticket_id, similar_ticket_id,
                           row_number() OVER (PARTITION BY ticket_id ORDER BY score DESC, similar_ticket_id) AS position
                    FROM ticket_similarities
                )
                DELETE FROM ticket_similarities s USING ranked r
                WHERE s.ticket_id = r.ticket_id AND s.similar_ticket_id = r.similar_ticket_id AND r.position > 5
                """).update();
    }

    public record Document(long id, String title, String description) {}
}
