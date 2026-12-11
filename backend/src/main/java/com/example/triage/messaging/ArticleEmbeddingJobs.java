package com.example.triage.messaging;

import com.example.triage.ai.EmbeddingService;
import com.example.triage.help.ArticleEmbeddingIndex;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpException;
import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageBuilder;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

final class ArticleEmbeddingJobs {
    private ArticleEmbeddingJobs() {}

    @Component
    @Profile("api")
    static class Publisher {
        private static final Logger log = LoggerFactory.getLogger(Publisher.class);
        private final ArticleEmbeddingIndex index;
        private final RabbitTemplate rabbit;
        private final ObjectMapper json;

        Publisher(ArticleEmbeddingIndex index, RabbitTemplate rabbit, ObjectMapper json) {
            this.index = index;
            this.rabbit = rabbit;
            this.json = json;
        }

        @EventListener(ApplicationReadyEvent.class)
        void backfill() {
            for (long id : index.missingIds()) {
                if (!queue(new ArticleEmbeddingRequested(id))) break;
            }
        }

        @TransactionalEventListener
        void afterCommit(ArticleEmbeddingRequested request) {
            queue(request);
        }

        private boolean queue(ArticleEmbeddingRequested request) {
            var message = MessageBuilder.withBody(json.valueToTree(request).toString().getBytes(java.nio.charset.StandardCharsets.UTF_8))
                    .setContentType("application/json").setDeliveryMode(MessageDeliveryMode.PERSISTENT).build();
            try {
                rabbit.send(RabbitConfig.EVENTS, RabbitConfig.ARTICLE_EMBED_REQUESTED, message);
                return true;
            } catch (AmqpException unavailable) {
                log.warn("Could not queue embedding for article {}. Startup can backfill it.", request.articleId());
                return false;
            }
        }
    }

    @Component
    @Profile("worker")
    static class Consumer {
        private final ArticleEmbeddingIndex index;
        private final EmbeddingService embeddings;
        private final ObjectMapper json;

        Consumer(ArticleEmbeddingIndex index, EmbeddingService embeddings, ObjectMapper json) {
            this.index = index;
            this.embeddings = embeddings;
            this.json = json;
        }

        @RabbitListener(queues = RabbitConfig.ARTICLE_EMBED_QUEUE)
        void consume(Message message) {
            ArticleEmbeddingRequested request;
            try {
                request = json.readValue(message.getBody(), ArticleEmbeddingRequested.class);
            } catch (IOException invalid) {
                throw new AmqpRejectAndDontRequeueException("Invalid article embedding request", invalid);
            }
            if (request == null || request.articleId() < 1) {
                throw new AmqpRejectAndDontRequeueException("Article embedding request needs a positive article id");
            }
            index.pending(request.articleId()).ifPresent(document ->
                    index.storeIfCurrent(document, embeddings.embedDocument(document.title(), document.contents())));
        }
    }
}
