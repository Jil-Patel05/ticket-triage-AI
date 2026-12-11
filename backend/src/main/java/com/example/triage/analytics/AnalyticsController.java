package com.example.triage.analytics;

import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize("hasRole('ADMIN')")
@Profile("api")
class AnalyticsController {
    private final JdbcClient jdbc;

    AnalyticsController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/analytics/summary")
    Summary summary() {
        var totals = jdbc.sql("""
                WITH latest AS (SELECT DISTINCT ON (ticket_id) ticket_id, latency_ms
                                FROM ai_predictions ORDER BY ticket_id, id DESC),
                     reviews AS (SELECT ticket_id, prediction_id, created_at, bool_and(accepted) AS accepted
                                 FROM feedback WHERE field <> 'DUPLICATE'
                                 GROUP BY ticket_id, prediction_id, created_at),
                     last_review AS (SELECT DISTINCT ON (ticket_id) ticket_id, accepted
                                     FROM reviews ORDER BY ticket_id, created_at DESC)
                SELECT count(*) AS tickets, count(latest.ticket_id) AS triaged,
                       count(*) FILTER (WHERE routing_source = 'AI') AS auto_routed,
                       count(last_review.ticket_id) AS reviewed,
                       count(*) FILTER (WHERE last_review.accepted) AS accepted,
                       count(*) FILTER (WHERE duplicate_of_id IS NOT NULL) AS duplicates,
                       COALESCE(avg(latest.latency_ms), 0) AS average_ms
                FROM tickets LEFT JOIN latest ON latest.ticket_id = tickets.id
                LEFT JOIN last_review ON last_review.ticket_id = tickets.id
                """).query(Totals.class).single();
        var categories = buckets("""
                SELECT c.name AS label, count(t.id) AS count
                FROM categories c LEFT JOIN tickets t ON t.category_id = c.id
                GROUP BY c.id ORDER BY count DESC, c.name
                """);
        var days = buckets("""
                SELECT to_char(day, 'YYYY-MM-DD') AS label, count(t.id) AS count
                FROM generate_series(current_date - 13, current_date, interval '1 day') d(day)
                LEFT JOIN tickets t ON t.created_at >= day AND t.created_at < day + interval '1 day'
                GROUP BY day ORDER BY day
                """);
        var confidence = buckets("""
                WITH latest AS (SELECT DISTINCT ON (ticket_id) category_confidence
                                FROM ai_predictions ORDER BY ticket_id, id DESC)
                SELECT concat(bucket * 10, '–', bucket * 10 + 10, '%') AS label,
                       count(latest.category_confidence) AS count
                FROM generate_series(0, 9) b(bucket)
                LEFT JOIN latest ON bucket = least(9, floor(latest.category_confidence * 10))
                GROUP BY bucket ORDER BY bucket
                """);
        return new Summary(totals, categories, days, confidence,
                changes("CATEGORY", "categories"), changes("TEAM", "teams"));
    }

    private List<Bucket> buckets(String sql) {
        return jdbc.sql(sql).query(Bucket.class).list();
    }

    @GetMapping("/api/admin/csat/summary")
    Satisfaction satisfaction() {
        var totals = jdbc.sql("SELECT count(*) AS count, avg(rating) AS average FROM csat_ratings")
                .query(RatingTotals.class).single();
        var low = jdbc.sql("""
                SELECT t.id AS ticket_id, t.title, r.rating, r.comment, r.created_at
                FROM csat_ratings r JOIN tickets t ON t.id = r.ticket_id
                WHERE r.rating <= 2 ORDER BY r.created_at DESC, t.id DESC LIMIT 10
                """).query(LowRating.class).list();
        return new Satisfaction(totals.count(), totals.average(), low);
    }

    private List<Change> changes(String field, String directory) {
        return jdbc.sql("""
                SELECT a.name AS suggested, b.name AS confirmed, count(*) AS count
                FROM feedback f JOIN %1$s a ON a.id::text = f.ai_value
                JOIN %1$s b ON b.id::text = f.human_value
                WHERE f.field = :field AND NOT f.accepted
                GROUP BY a.name, b.name ORDER BY count DESC, a.name, b.name LIMIT 8
                """.formatted(directory)).param("field", field).query(Change.class).list();
    }

    public record Totals(long tickets, long triaged, long autoRouted, long reviewed, long accepted,
                         long duplicates, double averageMs) {}
    public record Bucket(String label, long count) {}
    public record Change(String suggested, String confirmed, long count) {}
    public record Summary(Totals totals, List<Bucket> categories, List<Bucket> days, List<Bucket> confidence,
                          List<Change> confusions, List<Change> teamMoves) {}
    public record Satisfaction(long count, Double average, List<LowRating> recentLowRatings) {}
    public record LowRating(long ticketId, String title, int rating, String comment, OffsetDateTime createdAt) {}
    private record RatingTotals(long count, Double average) {}
}
