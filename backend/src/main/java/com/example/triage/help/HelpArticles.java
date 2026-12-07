package com.example.triage.help;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("api")
class HelpArticles {
    private final JdbcClient jdbc;

    HelpArticles(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<Summary> list(String query, Topic topic, int limit) {
        String documents = "to_tsvector('english', title || ' ' || summary || ' ' || body_md)";
        String terms = "websearch_to_tsquery('english', :query)";
        String rank = query.isBlank() ? "" : "ts_rank(" + documents + ", " + terms + ") DESC, ";
        String filter = query.isBlank() ? "" : " AND " + documents + " @@ " + terms;
        var statement = jdbc.sql("""
                SELECT slug, title, summary, topic
                FROM help_articles
                WHERE published AND (:topic IS NULL OR topic = :topic)
                """ + filter + " ORDER BY " + rank + "helpful_yes DESC, helpful_no, title, slug LIMIT :limit")
                .param("topic", topic == null ? null : topic.name(), java.sql.Types.VARCHAR)
                .param("limit", limit);
        if (!query.isBlank()) statement.param("query", query);
        return statement.query(Summary.class).list();
    }

    Optional<Article> find(String slug) {
        return jdbc.sql("""
                SELECT slug, title, summary, topic, body_md AS body, updated_at, helpful_yes, helpful_no
                FROM help_articles
                WHERE published AND slug = :slug
                """).param("slug", slug).query(Article.class).optional();
    }

    Optional<FeedbackCounts> recordFeedback(String slug, boolean helpful) {
        return jdbc.sql("""
                UPDATE help_articles
                SET helpful_yes = helpful_yes + CASE WHEN :helpful THEN 1 ELSE 0 END,
                    helpful_no = helpful_no + CASE WHEN :helpful THEN 0 ELSE 1 END
                WHERE published AND slug = :slug
                RETURNING helpful_yes, helpful_no
                """).param("slug", slug).param("helpful", helpful).query(FeedbackCounts.class).optional();
    }

    enum Topic { GETTING_STARTED, LOGIN_ACCESS, BILLING, INTEGRATIONS, TROUBLESHOOTING }

    record Summary(String slug, String title, String summary, Topic topic) {}
    record Article(String slug, String title, String summary, Topic topic, String body,
                   OffsetDateTime updatedAt, int helpfulYes, int helpfulNo) {}
    record FeedbackCounts(int helpfulYes, int helpfulNo) {}
}
