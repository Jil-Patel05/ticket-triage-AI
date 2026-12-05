package com.example.triage.evaluation;

import com.example.triage.ai.EmbeddingService;
import com.example.triage.triage.TriageEngine;
import com.example.triage.triage.TriageEngine.Decision;
import com.example.triage.triage.TriageEngine.Strategy;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.fasterxml.jackson.dataformat.csv.CsvMapper;
import com.fasterxml.jackson.dataformat.csv.CsvSchema;
import java.io.IOException;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("api")
class EvaluationRunner {
    private static final Logger log = LoggerFactory.getLogger(EvaluationRunner.class);
    private final JdbcClient jdbc;
    private final ObjectMapper json;
    private final EmbeddingService embeddings;
    private final TriageEngine triage;
    private final List<Sample> samples;
    private final Config config;

    EvaluationRunner(JdbcClient jdbc, ObjectMapper json, EmbeddingService embeddings, TriageEngine triage,
                     @Value("${spring.ai.ollama.chat.options.model}") String chatModel,
                     @Value("${triage.knn-k}") int k,
                     @Value("${triage.auto-route-threshold}") double autoRoute,
                     @Value("${triage.duplicate-threshold}") double duplicate) throws IOException {
        this.jdbc = jdbc;
        this.json = json;
        this.embeddings = embeddings;
        this.triage = triage;
        this.config = new Config(embeddings.modelName(), chatModel, k, autoRoute, duplicate, true);
        try (var stream = new ClassPathResource("data/eval_tickets.csv").getInputStream();
             var rows = new CsvMapper().readerFor(Sample.class).with(CsvSchema.emptySchema().withHeader())
                     .<Sample>readValues(stream)) {
            samples = rows.readAll();
        }
    }

    @EventListener(ApplicationReadyEvent.class)
    void markInterrupted() {
        jdbc.sql("""
                UPDATE evaluation_runs SET status = 'FAILED', error = 'The API restarted during this run.'
                WHERE status = 'RUNNING'
                """).update();
    }

    Run start(boolean includeLlm) {
        long indexed = jdbc.sql("""
                SELECT count(*) FROM ticket_embeddings e JOIN tickets t ON t.id = e.ticket_id
                WHERE t.source = 'SEED' AND t.is_labeled AND e.model = :model
                """).param("model", config.embeddingModel()).query(Long.class).single();
        long training = jdbc.sql("SELECT count(*) FROM tickets WHERE source = 'SEED' AND is_labeled")
                .query(Long.class).single();
        if (indexed < config.k() || indexed < training) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Wait for the training tickets to finish indexing.");
        }
        var settings = new Config(config.embeddingModel(), config.chatModel(), config.k(), config.autoRoute(),
                config.duplicate(), includeLlm);
        long id;
        try {
            id = jdbc.sql("""
                    INSERT INTO evaluation_runs (config, report, status, total)
                    VALUES (CAST(:config AS jsonb), '{}'::jsonb, 'RUNNING', :total) RETURNING id
                    """).param("config", json.valueToTree(settings).toString()).param("total", samples.size())
                    .query(Long.class).single();
        } catch (DuplicateKeyException running) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An evaluation is already running.");
        }
        Thread.ofVirtual().name("evaluation-" + id).start(() -> evaluate(id, settings));
        return run(id);
    }

    Run latest() {
        return jdbc.sql("SELECT id FROM evaluation_runs ORDER BY id DESC LIMIT 1")
                .query(Long.class).optional().map(this::run).orElse(null);
    }

    private Run run(long id) {
        return jdbc.sql("""
                SELECT id, created_at, status, processed, total, error, config, report
                FROM evaluation_runs WHERE id = :id
                """).param("id", id).query((rs, row) -> {
                    try {
                        return new Run(rs.getLong("id"), rs.getObject("created_at", OffsetDateTime.class),
                                rs.getString("status"), rs.getInt("processed"), rs.getInt("total"),
                                rs.getString("error"), json.readTree(rs.getString("config")),
                                json.readTree(rs.getString("report")));
                    } catch (IOException invalid) {
                        throw new SQLException("Invalid evaluation JSON", invalid);
                    }
                }).single();
    }

    private void evaluate(long id, Config settings) {
        try {
            var teams = new LinkedHashMap<String, Integer>();
            jdbc.sql("SELECT code, default_team_id FROM categories ORDER BY id").query((rs, row) ->
                    Map.entry(rs.getString(1), rs.getInt(2))).list()
                    .forEach(entry -> teams.put(entry.getKey(), entry.getValue()));
            var results = new ArrayList<Result>();
            int llmResults = 0;
            for (var sample : samples) {
                long started = System.nanoTime();
                float[] vector = embeddings.embedDocument(sample.title(), sample.description());
                long embedMs = elapsed(started);
                var evidence = triage.evidence(sample.title(), sample.description(), Arrays.toString(vector),
                        0, settings.includeLlm() ? Strategy.HYBRID : Strategy.KNN_ONLY, true);
                if (evidence.llm() != null) llmResults++;
                var decisions = new EnumMap<Strategy, Decision>(Strategy.class);
                for (var strategy : Strategy.values()) {
                    if (settings.includeLlm() || strategy == Strategy.KNN_ONLY) {
                        decisions.put(strategy, triage.decide(evidence, strategy, false));
                    }
                }
                long totalMs = elapsed(started);
                // The retrieval benchmark sends the same title to semantic search and PostgreSQL.
                float[] queryVector = embeddings.embedQuery(sample.title());
                results.add(new Result(sample, vector, queryVector, decisions, embedMs, evidence.llmMs(), totalMs));
                jdbc.sql("UPDATE evaluation_runs SET processed = :processed WHERE id = :id")
                        .param("processed", results.size()).param("id", id).update();
            }
            var report = EvaluationMetrics.report(results, teams, keywordHits(), settings, llmResults);
            jdbc.sql("UPDATE evaluation_runs SET status = 'COMPLETED', report = CAST(:report AS jsonb) WHERE id = :id")
                    .param("report", json.valueToTree(report).toString()).param("id", id).update();
        } catch (RuntimeException error) {
            log.error("Evaluation {} failed", id, error);
            jdbc.sql("UPDATE evaluation_runs SET status = 'FAILED', error = :error WHERE id = :id")
                    .param("error", "Evaluation failed. Check Ollama and indexing, then run it again.")
                    .param("id", id).update();
        }
    }

    private long keywordHits() {
        // Apply the queue's PostgreSQL search to the held-out titles, with the same top-five cutoff as semantic retrieval.
        return jdbc.sql("""
                WITH documents AS (
                    SELECT id, title, duplicate_group,
                           to_tsvector('english', title || ' ' || description) AS document
                    FROM jsonb_to_recordset(CAST(:samples AS jsonb))
                         AS sample(id int, title text, description text, duplicate_group text)
                )
                SELECT count(*) FROM documents origin
                CROSS JOIN LATERAL (
                    SELECT candidate.duplicate_group FROM documents candidate
                    WHERE candidate.id <> origin.id
                      AND candidate.document @@ websearch_to_tsquery('english', origin.title)
                    ORDER BY ts_rank_cd(candidate.document, websearch_to_tsquery('english', origin.title)) DESC,
                             candidate.id LIMIT 5
                ) hit
                WHERE origin.duplicate_group <> '' AND hit.duplicate_group = origin.duplicate_group
                """).param("samples", json.valueToTree(samples).toString()).query(Long.class).single();
    }

    private static long elapsed(long started) {
        return (System.nanoTime() - started) / 1_000_000;
    }

    public record Run(long id, OffsetDateTime createdAt, String status, int processed, int total, String error,
                      JsonNode config, JsonNode report) {}
    record Config(String embeddingModel, String chatModel, int k, double autoRoute, double duplicate, boolean includeLlm) {}
    record Result(Sample sample, float[] vector, float[] queryVector, Map<Strategy, Decision> decisions, long embedMs, long llmMs,
                  long totalMs) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    record Sample(int id, String title, String description, String category, String priority, boolean isUrgent,
                  String duplicateGroup) {}
}
