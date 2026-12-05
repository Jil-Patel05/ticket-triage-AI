package com.example.triage.messaging;

import com.example.triage.similarity.EmbeddingIndex;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpException;
import org.springframework.amqp.core.MessageBuilder;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@Profile("api")
class EmbeddingPublisher {
    private static final Logger log = LoggerFactory.getLogger(EmbeddingPublisher.class);
    private final RabbitTemplate rabbit;
    private final ObjectMapper json;
    private final EmbeddingIndex index;

    EmbeddingPublisher(RabbitTemplate rabbit, ObjectMapper json, EmbeddingIndex index) {
        this.rabbit = rabbit;
        this.json = json;
        this.index = index;
    }

    @EventListener(ApplicationReadyEvent.class)
    void queueBackfill() {
        // The seeder's startup transaction has committed, including on an empty database.
        index.refreshLinks();
        var ids = index.missingTicketIds();
        int queued = 0;
        for (long id : ids) {
            if (!publish(new EmbeddingRequested(id))) break;
            queued++;
        }
        log.info("Queued {}/{} tickets missing embeddings", queued, ids.size());
    }

    @TransactionalEventListener
    void afterCommit(EmbeddingRequested request) {
        publish(request);
    }

    private boolean publish(EmbeddingRequested request) {
        byte[] payload = json.valueToTree(request).toString().getBytes(StandardCharsets.UTF_8);
        var message = MessageBuilder.withBody(payload).setContentType("application/json")
                .setDeliveryMode(MessageDeliveryMode.PERSISTENT).build();
        try {
            rabbit.send(RabbitConfig.EVENTS, RabbitConfig.EMBED_REQUESTED, message);
            return true;
        } catch (AmqpException unavailable) {
            log.warn("Could not queue embedding for ticket {}. The next startup can backfill it.", request.ticketId());
            return false;
        }
    }
}
