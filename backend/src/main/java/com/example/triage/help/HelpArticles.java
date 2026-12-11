package com.example.triage.help;

import com.example.triage.ai.EmbeddingService;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("api")
class HelpArticles {
    private static final Logger log = LoggerFactory.getLogger(HelpArticles.class);
    private static final String TOPIC_FILTER = " AND (:topic IS NULL OR topic = :topic)";
    private final JdbcClient jdbc;
    private final EmbeddingService embeddings;

    HelpArticles(JdbcClient jdbc, EmbeddingService embeddings) {
        this.jdbc = jdbc;
        this.embeddings = embeddings;
    }

    List<Summary> search(String query, Topic topic, int limit) {
        if (query.isBlank()) return list("", topic, limit);
        var matches = semantic(query, topic, limit).stream().map(Match::asSummary);
        // Include keyword matches while new or edited articles are waiting for an embedding.
        var keywords = list(query, topic, limit);
        return java.util.stream.Stream.concat(matches, keywords.stream()).distinct().limit(limit).toList();
    }

    List<Suggestion> suggest(String query) {
        var matches = semantic(query, null, 3);
        if (matches.isEmpty()) {
            return list(query, null, 3).stream().map(article -> Suggestion.of(article, false)).toList();
        }
        return matches.stream().map(match -> Suggestion.of(match.asSummary(), match.distance() <= 0.36)).toList();
    }

    private List<Match> semantic(String query, Topic topic, int limit) {
        float[] vector;
        try {
            vector = embeddings.embedQuery(query);
        } catch (RuntimeException unavailable) {
            log.debug("Article query embedding unavailable", unavailable);
            return List.of();
        }
        var matches = jdbc.sql("""
                SELECT slug, title, summary, topic, e.embedding <=> CAST(:vector AS vector) AS distance
                FROM help_articles a JOIN help_article_embeddings e ON e.article_id = a.id
                WHERE published AND e.model = :model
                  AND e.embedding <=> CAST(:vector AS vector) <= 0.46
                """ + TOPIC_FILTER + " ORDER BY e.embedding <=> CAST(:vector AS vector), a.id LIMIT :limit")
                .param("vector", Arrays.toString(vector)).param("model", embeddings.modelName())
                .param("topic", topic == null ? null : topic.name(), java.sql.Types.VARCHAR)
                .param("limit", limit).query(Match.class).list();
        if (matches.isEmpty()) return matches;
        double cutoff = matches.getFirst().distance() + 0.09;
        return matches.stream().filter(match -> match.distance() <= cutoff).toList();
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
    private record Match(String slug, String title, String summary, Topic topic, double distance) {
        Summary asSummary() { return new Summary(slug, title, summary, topic); }
    }
    record Suggestion(String slug, String title, String summary, Topic topic, boolean strong) {
        static Suggestion of(Summary article, boolean strong) {
            return new Suggestion(article.slug(), article.title(), article.summary(), article.topic(), strong);
        }
    }
    record Article(String slug, String title, String summary, Topic topic, String body,
                   OffsetDateTime updatedAt, int helpfulYes, int helpfulNo) {}
    record FeedbackCounts(int helpfulYes, int helpfulNo) {}
}
