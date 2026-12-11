package com.example.triage.help;

import com.example.triage.ai.EmbeddingService;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class ArticleEmbeddingIndex {
    private final JdbcClient jdbc;
    private final EmbeddingService embeddings;

    ArticleEmbeddingIndex(JdbcClient jdbc, EmbeddingService embeddings) {
        this.jdbc = jdbc;
        this.embeddings = embeddings;
    }

    public List<Long> missingIds() {
        return jdbc.sql("""
                SELECT a.id FROM help_articles a
                WHERE NOT EXISTS (SELECT 1 FROM help_article_embeddings e WHERE e.article_id = a.id AND e.model = :model)
                ORDER BY a.published DESC, a.id
                """).param("model", embeddings.modelName()).query(Long.class).list();
    }

    public Optional<Document> pending(long id) {
        return jdbc.sql("""
                SELECT id, title, summary || E'\n' || body_md AS contents, updated_at
                FROM help_articles a WHERE id = :id
                AND NOT EXISTS (SELECT 1 FROM help_article_embeddings e WHERE e.article_id = a.id AND e.model = :model)
                """).param("id", id).param("model", embeddings.modelName()).query(Document.class).optional();
    }

    public void storeIfCurrent(Document document, float[] vector) {
        // Serialize this write with edits and ignore an embedding computed from an older article.
        jdbc.sql("""
                INSERT INTO help_article_embeddings (article_id, embedding, model)
                SELECT id, CAST(:vector AS vector), :model FROM help_articles
                WHERE id = :id AND updated_at = :updated FOR UPDATE
                ON CONFLICT (article_id) DO UPDATE SET embedding = excluded.embedding, model = excluded.model
                """).param("vector", Arrays.toString(vector)).param("model", embeddings.modelName())
                .param("id", document.id()).param("updated", document.updatedAt()).update();
    }

    public record Document(long id, String title, String contents, OffsetDateTime updatedAt) {}
}
