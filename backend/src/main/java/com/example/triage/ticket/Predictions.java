package com.example.triage.ticket;

import com.example.triage.triage.TriageEngine.Choice;
import com.example.triage.triage.TriageEngine.Knn;
import com.example.triage.triage.TriageEngine.Neighbor;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("api")
class Predictions {
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    Predictions(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    Optional<Prediction> latest(long id) {
        return jdbc.sql("""
                SELECT p.*, c.code AS category_code, k.code AS knn_code, l.code AS llm_code, tm.name AS team_name
                FROM ai_predictions p
                LEFT JOIN categories c ON c.id=p.category_id
                LEFT JOIN categories k ON k.id=p.knn_category_id
                LEFT JOIN categories l ON l.id=p.llm_category_id
                LEFT JOIN teams tm ON tm.id=p.team_id
                WHERE p.ticket_id=:id ORDER BY p.id DESC LIMIT 1
                """).param("id", id).query((row, number) -> new Prediction(row.getLong("id"), row.getShort("category_id"),
                new Choice(row.getString("category_code"), row.getDouble("category_confidence")),
                row.getShort("team_id"), row.getString("team_name"),
                row.getString("knn_code") == null ? null : new Knn(row.getString("knn_code"),
                        row.getDouble("knn_confidence"), read(row.getString("knn_neighbours"), new TypeReference<List<Neighbor>>() {})),
                row.getString("llm_code") == null ? null : new Llm(row.getString("llm_code")),
                row.getString("priority"), row.getBoolean("is_urgent"),
                read(row.getString("urgency_reasons"), new TypeReference<List<String>>() {}),
                row.getString("sentiment"), row.getString("summary"), row.getString("suggested_reply"), row.getBoolean("possible_incident"),
                new Models(row.getString("embedding_model"), row.getString("llm_model")),
                row.getInt("latency_ms"), row.getBoolean("llm_fallback_used"), row.getString("strategy"))).optional();
    }

    Map<Long, Summary> summaries(List<Long> ids) {
        return jdbc.sql("""
                SELECT DISTINCT ON (ticket_id) ticket_id, summary, category_confidence AS confidence
                FROM ai_predictions WHERE ticket_id IN (:ids) ORDER BY ticket_id,id DESC
                """).param("ids", ids).query(Summary.class).list().stream()
                .collect(Collectors.toMap(Summary::ticketId, Function.identity()));
    }

    List<Feedback> feedback(long id) {
        return jdbc.sql("""
                SELECT f.id,f.field,f.ai_value,f.human_value,f.accepted,u.full_name AS agent,
                       f.created_at
                FROM feedback f LEFT JOIN users u ON u.id=f.agent_id
                WHERE f.ticket_id=:id ORDER BY f.id DESC
                """).param("id", id).query(Feedback.class).list();
    }

    private <T> List<T> read(String source, TypeReference<List<T>> type) {
        if (source == null) return List.of();
        try {
            return json.readValue(source, type);
        } catch (JsonProcessingException invalid) {
            throw new IllegalStateException("Stored prediction evidence is invalid", invalid);
        }
    }

    record Llm(String code) {}
    record Models(String embedding, String llm) {}
    record Summary(long ticketId, String summary, double confidence) {}
    record Prediction(long id, short categoryId, Choice category, short teamId, String suggestedTeam,
                      Knn knn, Llm llm, String priority, boolean isUrgent, List<String> urgencyReasons,
                      String sentiment, String summary, String suggestedReply, boolean possibleIncident, Models models,
                      int latencyMs, boolean fallback, String strategy) {}
    record Feedback(long id, String field, String aiValue, String humanValue, boolean accepted, String agent, Instant createdAt) {}
}
