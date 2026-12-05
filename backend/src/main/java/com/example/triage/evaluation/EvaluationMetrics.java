package com.example.triage.evaluation;

import com.example.triage.evaluation.EvaluationRunner.Config;
import com.example.triage.evaluation.EvaluationRunner.Result;
import com.example.triage.triage.TriageEngine.Strategy;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.ToLongFunction;

final class EvaluationMetrics {
    private static final List<String> PRIORITIES = List.of("P1", "P2", "P3", "P4");
    private static final String MISSING = "NO_PREDICTION";

    private EvaluationMetrics() {}

    static Report report(List<Result> results, Map<String, Integer> teams, long keywordHits, Config config,
                         int llmResults) {
        var strategies = Arrays.stream(Strategy.values())
                .filter(strategy -> config.includeLlm() || strategy == Strategy.KNN_ONLY)
                .map(strategy -> classify(results, teams, strategy, config.autoRoute())).toList();
        var pairs = new ArrayList<Pair>();
        long semanticHits = 0;
        long possibleHits = 0;
        for (int i = 0; i < results.size(); i++) {
            var origin = results.get(i);
            String group = origin.sample().duplicateGroup();
            var nearest = new ArrayList<Pair>();
            for (int j = 0; j < results.size(); j++) {
                if (i == j) continue;
                var candidate = results.get(j);
                boolean duplicate = group != null && !group.isBlank() && group.equals(candidate.sample().duplicateGroup());
                nearest.add(new Pair(cosine(origin.queryVector(), candidate.vector()), duplicate));
                if (i < j) pairs.add(new Pair(cosine(origin.vector(), candidate.vector()), duplicate));
            }
            possibleHits += nearest.stream().filter(Pair::duplicate).count();
            semanticHits += nearest.stream().sorted(Comparator.comparingDouble(Pair::score).reversed())
                    .limit(5).filter(Pair::duplicate).count();
        }
        var duplicateSweep = new ArrayList<DuplicatePoint>();
        for (int percent = 70; percent <= 95; percent++) {
            duplicateSweep.add(duplicateAt(pairs, percent / 100.0));
        }
        return new Report(results.size(), llmResults, strategies, duplicateAt(pairs, config.duplicate()),
                duplicateSweep, ratio(semanticHits, possibleHits), ratio(keywordHits, possibleHits),
                latency(results, Result::embedMs), config.includeLlm() ? latency(results, Result::llmMs) : null,
                latency(results, Result::totalMs));
    }

    private static StrategyMetrics classify(List<Result> results, Map<String, Integer> teams, Strategy strategy,
                                            double threshold) {
        var matrix = new LinkedHashMap<String, Map<String, Long>>();
        for (var label : teams.keySet()) {
            var row = new LinkedHashMap<String, Long>();
            teams.keySet().forEach(code -> row.put(code, 0L));
            row.put(MISSING, 0L);
            matrix.put(label, row);
        }
        long categoryCorrect = 0, teamCorrect = 0, priorityCorrect = 0, nearPriority = 0, predicted = 0;
        long urgentCorrect = 0, urgentPredicted = 0, urgentActual = 0;
        var choices = new ArrayList<RouteChoice>();
        for (var result : results) {
            var sample = result.sample();
            var decision = result.decisions().get(strategy);
            String code = decision == null ? MISSING : decision.category().code();
            matrix.get(sample.category()).merge(code, 1L, Long::sum);
            if (sample.isUrgent()) urgentActual++;
            if (decision == null) continue;
            predicted++;
            boolean categoryMatch = code.equals(sample.category());
            if (categoryMatch) categoryCorrect++;
            boolean teamMatch = teams.get(sample.category()).equals(teams.get(code));
            if (teamMatch) teamCorrect++;
            int error = Math.abs(PRIORITIES.indexOf(sample.priority()) - PRIORITIES.indexOf(decision.priority()));
            if (error == 0) priorityCorrect++;
            if (error <= 1) nearPriority++;
            if (decision.isUrgent()) {
                urgentPredicted++;
                if (sample.isUrgent()) urgentCorrect++;
            }
            choices.add(new RouteChoice(decision.category().confidence(), teamMatch));
        }
        var perCategory = new LinkedHashMap<String, Scores>();
        matrix.forEach((label, row) -> perCategory.put(label, scores(row.get(label),
                matrix.values().stream().mapToLong(counts -> counts.get(label)).sum(),
                row.values().stream().mapToLong(Long::longValue).sum())));
        double macroF1 = perCategory.values().stream().mapToDouble(Scores::f1).average().orElse(0);
        int n = results.size();
        var sweep = new ArrayList<RoutePoint>();
        for (int percent = 50; percent <= 95; percent += 5) {
            sweep.add(routeAt(choices, n, percent / 100.0));
        }
        return new StrategyMetrics(strategy, predicted, ratio(categoryCorrect, n), macroF1, ratio(teamCorrect, n),
                ratio(priorityCorrect, n), ratio(nearPriority, n), scores(urgentCorrect, urgentPredicted, urgentActual),
                routeAt(choices, n, threshold), sweep, perCategory, matrix);
    }

    private static RoutePoint routeAt(List<RouteChoice> choices, int total, double threshold) {
        long routed = 0, correct = 0;
        for (var pick : choices) {
            if (pick.confidence() >= threshold) {
                routed++;
                if (pick.correct()) correct++;
            }
        }
        return new RoutePoint(threshold, routed, ratio(routed, total), ratio(correct, routed));
    }

    private static DuplicatePoint duplicateAt(List<Pair> pairs, double threshold) {
        long predicted = 0, actual = 0, correct = 0;
        for (var pair : pairs) {
            if (pair.duplicate()) actual++;
            if (pair.score() >= threshold) {
                predicted++;
                if (pair.duplicate()) correct++;
            }
        }
        return new DuplicatePoint(threshold, predicted, actual, scores(correct, predicted, actual));
    }

    private static double cosine(float[] a, float[] b) {
        double dot = 0, lengthA = 0, lengthB = 0;
        for (int i = 0; i < a.length; i++) {
            dot += (double) a[i] * b[i];
            lengthA += (double) a[i] * a[i];
            lengthB += (double) b[i] * b[i];
        }
        return dot / Math.sqrt(lengthA * lengthB);
    }

    private static Scores scores(long tp, long predicted, long actual) {
        return new Scores(ratio(tp, predicted), ratio(tp, actual), ratio(2 * tp, predicted + actual));
    }

    private static double ratio(long numerator, long denominator) {
        return denominator == 0 ? 0 : (double) numerator / denominator;
    }

    private static Latency latency(List<Result> results, ToLongFunction<Result> elapsed) {
        long[] sorted = results.stream().mapToLong(elapsed).sorted().toArray();
        return new Latency(percentile(sorted, .50), percentile(sorted, .95));
    }

    private static long percentile(long[] sorted, double quantile) {
        return sorted.length == 0 ? 0 : sorted[(int) Math.ceil(sorted.length * quantile) - 1];
    }

    record Report(int samples, int llmResults, List<StrategyMetrics> strategies, DuplicatePoint duplicates,
                  List<DuplicatePoint> duplicateSweep, double semanticRecall, double keywordRecall,
                  Latency embedding, Latency llm, Latency total) {}
    record StrategyMetrics(Strategy strategy, long predictions, double categoryAccuracy, double macroF1,
                           double teamAccuracy, double priorityAccuracy, double priorityWithinOne, Scores urgency,
                           RoutePoint routing, List<RoutePoint> routingSweep, Map<String, Scores> perCategory,
                           Map<String, Map<String, Long>> matrix) {}
    record RouteChoice(double confidence, boolean correct) {}
    record RoutePoint(double threshold, long routed, double coverage, double precision) {}
    record Pair(double score, boolean duplicate) {}
    record DuplicatePoint(double threshold, long predicted, long actual, Scores scores) {}
    record Scores(double precision, double recall, double f1) {}
    record Latency(long p50, long p95) {}
}
