package com.example.triage.triage;

import com.example.triage.ai.EmbeddingService;
import com.example.triage.ai.TriageLlmClient;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

@Service
public class TriageEngine {
    private static final Logger log = LoggerFactory.getLogger(TriageEngine.class);
    private static final List<String> PRIORITIES = List.of("P1", "P2", "P3", "P4");
    private final JdbcClient jdbc;
    private final TriageLlmClient llm;
    private final String model;
    private final int k;
    private final int urgencyThreshold;
    private final List<Signal> signals;

    TriageEngine(JdbcClient jdbc, TriageLlmClient llm, EmbeddingService embeddings,
                 @Value("${triage.knn-k:7}") int k,
                 @Value("${triage.urgency-rule-score}") int urgencyThreshold,
                 @Value("${triage.urgency-keywords}") List<String> keywords) {
        if (k < 1 || k > 50 || urgencyThreshold < 1) throw new IllegalArgumentException("Invalid triage rule limits");
        this.jdbc = jdbc;
        this.llm = llm;
        this.model = embeddings.modelName();
        this.k = k;
        this.urgencyThreshold = urgencyThreshold;
        this.signals = keywords.stream().map(String::strip).filter(word -> !word.isEmpty()).distinct()
                .map(word -> new Signal(word, Pattern.compile("\\b" + Pattern.quote(word) + "\\b", Pattern.CASE_INSENSITIVE)))
                .toList();
    }

    public Evidence evidence(String title, String description, String vector, long excludeId, Strategy strategy,
                             boolean seedOnly) {
        return evidence(title, description, vector, excludeId, strategy, seedOnly, null);
    }

    public Evidence evidence(String title, String description, String vector, long excludeId, Strategy strategy,
                             boolean seedOnly, String impact) {
        var knn = strategy == Strategy.LLM_ONLY || vector == null ? null : nearest(vector, excludeId, seedOnly);
        TriageLlmClient.Result llmResult = null;
        long llmMs = 0;
        if (strategy != Strategy.KNN_ONLY) {
            long started = System.nanoTime();
            for (int attempt = 0; attempt < 2 && llmResult == null; attempt++) {
                try {
                    llmResult = llm.classify(title, description, impact);
                } catch (RuntimeException unavailable) {
                    log.warn("Triage model attempt {} failed ({})", attempt + 1, unavailable.getClass().getSimpleName());
                }
            }
            llmMs = (System.nanoTime() - started) / 1_000_000;
        }
        return new Evidence(title, description, knn, llmResult, llmMs);
    }

    private Knn nearest(String vector, long excludeId, boolean seedOnly) {
        var neighbors = jdbc.sql("""
                SELECT t.id AS ticket_id, t.title, c.code AS category,
                       1 - (e.embedding <=> CAST(:vector AS vector)) AS similarity
                FROM ticket_embeddings e JOIN tickets t ON e.ticket_id = t.id
                JOIN categories c ON c.id = t.category_id
                WHERE t.is_labeled AND e.model = :model AND t.id <> :exclude
                  AND (NOT :seedOnly OR t.source = 'SEED')
                ORDER BY similarity DESC, t.id LIMIT :k
                """).param("vector", vector).param("model", model).param("exclude", excludeId)
                .param("seedOnly", seedOnly).param("k", k).query(Neighbor.class).list();
        if (neighbors.size() < k) return null;
        var votes = new LinkedHashMap<String, Double>();
        for (var neighbor : neighbors) votes.merge(neighbor.category(), Math.max(0, neighbor.similarity()), Double::sum);
        double total = votes.values().stream().mapToDouble(Double::doubleValue).sum();
        if (total == 0) return null;
        // Equal votes follow the category of the closer neighbor.
        var best = votes.entrySet().stream().max(Map.Entry.comparingByValue()).orElseThrow();
        double confidence = best.getValue() / total;
        if (neighbors.getFirst().similarity() < 0.55) confidence = Math.min(confidence, 0.5);
        return new Knn(best.getKey(), confidence, neighbors);
    }

    public Decision decide(Evidence evidence, Strategy strategy, boolean incident) {
        Knn knn = strategy == Strategy.LLM_ONLY ? null : evidence.knn();
        var ai = strategy == Strategy.KNN_ONLY ? null : evidence.llm();
        if (knn == null && ai == null) return null;
        Choice category = choose(knn, ai);
        String priority = ai == null ? defaultPriority(category.code()) : ai.priority();
        String text = evidence.title() + "\n" + evidence.description();
        var reasons = new LinkedHashSet<String>();
        int ruleScore = 0;
        if (ai != null) reasons.addAll(ai.reasons());
        for (var signal : signals) {
            if (signal.pattern().matcher(text).find()) {
                ruleScore++;
                reasons.add("Mentions " + signal.word());
            }
        }
        if (text.chars().filter(c -> c == '!').count() >= 3) {
            ruleScore++;
            reasons.add("Repeated exclamation marks");
        }
        long letters = text.codePoints().filter(Character::isLetter).count();
        if (letters >= 12 && text.codePoints().filter(Character::isUpperCase).count() >= letters * 0.65) {
            ruleScore++;
            reasons.add("Most letters are capitalized");
        }
        if (incident) reasons.add("Several similar tickets were received recently");
        boolean urgent = incident || (ai != null && ai.urgent()) || ruleScore >= urgencyThreshold;
        if (incident) priority = "P1";
        else if (urgent && PRIORITIES.indexOf(priority) > 1) priority = "P2";
        String summary = ai == null ? evidence.title() : ai.summary();
        return new Decision(category, knn, ai == null ? null : ai.category(), priority, urgent, List.copyOf(reasons),
                ai == null ? "NEUTRAL" : ai.sentiment(), summary, incident, strategy == Strategy.HYBRID && ai == null);
    }

    private Choice choose(Knn knn, TriageLlmClient.Result ai) {
        if (knn == null) return new Choice(ai.category(), 0.60);
        if (ai == null) return new Choice(knn.code(), knn.confidence());
        if (knn.code().equals(ai.category())) return new Choice(knn.code(), Math.min(0.99, Math.max(0.60, knn.confidence()) + 0.10));
        if (knn.confidence() >= 0.70) return new Choice(knn.code(), knn.confidence() * 0.85);
        return new Choice(ai.category(), 0.55);
    }

    private String defaultPriority(String category) {
        return switch (category) {
            case "OUTAGE_PERFORMANCE" -> "P2";
            case "FEATURE_REQUEST" -> "P4";
            default -> "P3";
        };
    }

    public enum Strategy { KNN_ONLY, LLM_ONLY, HYBRID }
    public record Neighbor(long ticketId, String title, String category, double similarity) {}
    public record Knn(String code, double confidence, List<Neighbor> neighbours) {}
    public record Choice(String code, double confidence) {}
    public record Evidence(String title, String description, Knn knn, TriageLlmClient.Result llm, long llmMs) {}
    public record Decision(Choice category, Knn knn, String llmCategory, String priority, boolean isUrgent,
                           List<String> urgencyReasons, String sentiment, String summary, boolean possibleIncident,
                           boolean fallback) {}
    private record Signal(String word, Pattern pattern) {}
}
