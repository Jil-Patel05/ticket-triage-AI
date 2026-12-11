package com.example.triage.help;

import com.example.triage.help.AdminHelpController.Article;
import com.example.triage.help.AdminHelpController.Edit;
import com.example.triage.messaging.ArticleEmbeddingRequested;
import java.util.List;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("api")
class HelpPublishing {
    private static final String FIELDS = "id, slug, title, summary, body_md AS body, topic, published, updated_at";
    private final JdbcClient jdbc;
    private final ApplicationEventPublisher events;

    HelpPublishing(JdbcClient jdbc, ApplicationEventPublisher events) {
        this.jdbc = jdbc;
        this.events = events;
    }

    List<Article> list() {
        return jdbc.sql("SELECT " + FIELDS + " FROM help_articles ORDER BY updated_at DESC, id DESC")
                .query(Article.class).list();
    }

    @Transactional
    Article save(Long id, Edit edit) {
        String sql = id == null ? """
                INSERT INTO help_articles (slug, title, summary, body_md, topic, published)
                VALUES (:slug, :title, :summary, :body, :topic, :published)
                """ : """
                UPDATE help_articles SET slug = :slug, title = :title, summary = :summary, body_md = :body,
                    topic = :topic, published = :published, updated_at = clock_timestamp()
                WHERE id = :id
                """;
        var statement = jdbc.sql(sql + " RETURNING " + FIELDS)
                .param("slug", edit.slug()).param("title", edit.title().strip()).param("summary", edit.summary().strip())
                .param("body", edit.body().strip()).param("topic", edit.topic().name()).param("published", edit.published());
        if (id != null) statement.param("id", id);
        Article article;
        try {
            article = statement.query(Article.class).optional().orElseThrow(HelpPublishing::missing);
        } catch (DuplicateKeyException conflict) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That article address is already in use.", conflict);
        }
        if (id != null) jdbc.sql("DELETE FROM help_article_embeddings WHERE article_id = :id").param("id", id).update();
        events.publishEvent(new ArticleEmbeddingRequested(article.id()));
        return article;
    }

    void delete(long id) {
        if (jdbc.sql("DELETE FROM help_articles WHERE id = :id").param("id", id).update() == 0) throw missing();
    }

    long deflectionCount() {
        return jdbc.sql("SELECT count(*) FROM help_deflections").query(Long.class).single();
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "We could not find that help article.");
    }
}
