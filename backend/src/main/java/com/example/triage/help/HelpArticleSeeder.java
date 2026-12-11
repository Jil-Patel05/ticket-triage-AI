package com.example.triage.help;

import com.fasterxml.jackson.dataformat.csv.CsvMapper;
import com.fasterxml.jackson.dataformat.csv.CsvSchema;
import java.io.IOException;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("api")
class HelpArticleSeeder implements ApplicationRunner {
    private final JdbcClient jdbc;

    HelpArticleSeeder(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional(rollbackFor = IOException.class)
    public void run(ApplicationArguments args) throws IOException {
        if (jdbc.sql("INSERT INTO help_article_seed VALUES (true) ON CONFLICT DO NOTHING").update() == 0) return;
        try (var resource = new ClassPathResource("data/help_articles.csv").getInputStream();
             var rows = new CsvMapper().readerFor(SeedArticle.class)
                     .with(CsvSchema.emptySchema().withHeader()).<SeedArticle>readValues(resource)) {
            for (SeedArticle article : rows.readAll()) {
                jdbc.sql("""
                        INSERT INTO help_articles (slug, title, summary, topic, body_md)
                        VALUES (:slug, :title, :summary, :topic, :body)
                        ON CONFLICT (slug) DO NOTHING
                        """)
                        .param("slug", article.slug()).param("title", article.title())
                        .param("summary", article.summary()).param("topic", article.topic().name())
                        .param("body", article.body()).update();
            }
        }
    }

    record SeedArticle(String slug, String title, String summary, HelpArticles.Topic topic, String body) {}
}
