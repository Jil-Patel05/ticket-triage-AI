package com.example.triage.messaging;

import com.example.triage.ai.EmbeddingService;
import com.example.triage.similarity.EmbeddingIndex;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("worker")
class EmbeddingConsumer {
    private final EmbeddingIndex index;
    private final EmbeddingService embeddings;
    private final ObjectMapper json;

    EmbeddingConsumer(EmbeddingIndex index, EmbeddingService embeddings, ObjectMapper json) {
        this.index = index;
        this.embeddings = embeddings;
        this.json = json;
    }

    @RabbitListener(queues = RabbitConfig.EMBED_QUEUE)
    void consume(Message message) {
        EmbeddingRequested request;
        try {
            request = json.readValue(message.getBody(), EmbeddingRequested.class);
        } catch (IOException invalid) {
            throw new AmqpRejectAndDontRequeueException("Invalid embedding request", invalid);
        }
        if (request == null || request.ticketId() < 1) {
            throw new AmqpRejectAndDontRequeueException("Embedding request needs a positive ticket id");
        }
        index.pendingDocument(request.ticketId()).ifPresent(document ->
                index.storeIfCurrent(document, embeddings.embedDocument(document.title(), document.description())));
    }
}
