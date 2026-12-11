package com.example.triage.triage;

import com.example.triage.ai.EmbeddingService;
import com.example.triage.ai.TriageLlmClient;
import com.example.triage.messaging.TriageRequested;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Types;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
@Profile("worker")
public class TriageStore {
    private final JdbcClient jdbc;
    private final ObjectMapper json;
    private final EmbeddingService embeddings;
    private final TriageLlmClient llm;
    private final double threshold;

    TriageStore(JdbcClient jdbc, ObjectMapper json, EmbeddingService embeddings, TriageLlmClient llm,
                @Value("${triage.auto-route-threshold}") double threshold) {
        if (threshold < 0 || threshold > 1 || !Double.isFinite(threshold)) throw new IllegalArgumentException("Invalid routing threshold");
        this.jdbc = jdbc;
        this.json = json;
        this.embeddings = embeddings;
        this.llm = llm;
        this.threshold = threshold;
    }

    public Optional<Input> claim(TriageRequested request, UUID claim, boolean resume) {
        // Only a retry or broker redelivery can resume its own claim, even when a new publish copies its ID.
        return jdbc.sql("""
                UPDATE tickets SET status='TRIAGING', triage_claim=:claim, updated_at=now(), triage_error=NULL
                WHERE id=:id AND triage_run=:run
                  AND (status='NEW' OR (:resume AND status='TRIAGING' AND triage_claim=:claim))
                RETURNING title,description,impact
                """).param("id", request.ticketId()).param("run", request.run()).param("claim", claim).param("resume", resume)
                .query(Input.class).optional();
    }

    @Transactional
    public boolean finish(TriageRequested request, UUID claim, TriageEngine.Strategy strategy,
                          TriageEngine.Decision decision, int latencyMs) {
        var route = jdbc.sql("SELECT id, default_team_id FROM categories WHERE code=:code")
                .param("code", decision.category().code()).query(Route.class).single();
        boolean auto = decision.category().confidence() >= threshold;
        int written = jdbc.sql("""
                UPDATE tickets SET status=:status, category_id=:category, priority=:priority, is_urgent=:urgent,
                    team_id=:team, routing_source=:source, updated_at=now(), triage_claim=NULL
                WHERE id=:id AND triage_run=:run AND status='TRIAGING' AND triage_claim=:claim
                """).param("id", request.ticketId()).param("run", request.run()).param("claim", claim)
                .param("status", auto ? "ROUTED" : "NEEDS_REVIEW").param("category", auto ? route.id() : null, Types.SMALLINT)
                .param("priority", auto ? decision.priority() : null, Types.VARCHAR).param("urgent", auto && decision.isUrgent())
                .param("team", auto ? route.defaultTeamId() : null, Types.SMALLINT).param("source", auto ? "AI" : null, Types.VARCHAR).update();
        if (written == 0) return false;
        var knn = decision.knn();
        jdbc.sql("""
                INSERT INTO ai_predictions (ticket_id,strategy,category_id,category_confidence,team_id,knn_category_id,
                  knn_confidence,knn_neighbours,llm_category_id,priority,is_urgent,urgency_reasons,sentiment,summary,
                  possible_incident,embedding_model,llm_model,latency_ms,llm_fallback_used)
                VALUES (:id,:strategy,:category,:confidence,:team,(SELECT id FROM categories WHERE code=:knnCode),
                  :knnConfidence,CAST(:neighbors AS jsonb),(SELECT id FROM categories WHERE code=:llmCode),
                  :priority,:urgent,CAST(:reasons AS jsonb),:sentiment,:summary,:incident,:embedding,:llm,:latency,:fallback)
                """).param("id", request.ticketId()).param("strategy", strategy.name()).param("category", route.id())
                .param("confidence", decision.category().confidence()).param("team", route.defaultTeamId())
                .param("knnCode", knn == null ? null : knn.code(), Types.VARCHAR)
                .param("knnConfidence", knn == null ? null : knn.confidence(), Types.DOUBLE)
                .param("neighbors", encode(knn == null ? List.of() : knn.neighbours()))
                .param("llmCode", decision.llmCategory(), Types.VARCHAR).param("priority", decision.priority())
                .param("urgent", decision.isUrgent()).param("reasons", encode(decision.urgencyReasons()))
                .param("sentiment", decision.sentiment()).param("summary", decision.summary())
                .param("incident", decision.possibleIncident()).param("embedding", embeddings.modelName())
                .param("llm", strategy == TriageEngine.Strategy.KNN_ONLY ? null : llm.modelName(), Types.VARCHAR)
                .param("latency", latencyMs).param("fallback", decision.fallback()).update();
        return true;
    }

    public void fail(TriageRequested request, UUID claim) {
        jdbc.sql("""
                UPDATE tickets SET status='TRIAGE_FAILED',
                    triage_error='Triage did not finish. Run triage again or set the ticket fields yourself.',
                    updated_at=now(), triage_claim=NULL
                WHERE id=:id AND triage_run=:run AND status='TRIAGING' AND triage_claim=:claim
                """).param("id", request.ticketId()).param("run", request.run()).param("claim", claim).update();
    }

    private String encode(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException invalid) {
            throw new IllegalStateException("Could not store triage evidence", invalid);
        }
    }

    public record Input(String title, String description, String impact) {}
    private record Route(short id, short defaultTeamId) {}
}
