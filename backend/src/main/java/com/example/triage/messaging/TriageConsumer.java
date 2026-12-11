package com.example.triage.messaging;

import com.example.triage.ai.EmbeddingService;
import com.example.triage.similarity.EmbeddingIndex;
import com.example.triage.triage.Incidents;
import com.example.triage.triage.TriageEngine;
import com.example.triage.triage.TriageStore;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.retry.support.RetrySynchronizationManager;
import org.springframework.stereotype.Component;

@Component
@Profile("worker")
class TriageConsumer {
    private static final Logger log = LoggerFactory.getLogger(TriageConsumer.class);
    private final ObjectMapper json;
    private final TriageStore store;
    private final EmbeddingIndex index;
    private final EmbeddingService embeddings;
    private final TriageEngine engine;
    private final Incidents incidents;
    private final TriageEngine.Strategy strategy;

    TriageConsumer(ObjectMapper json, TriageStore store, EmbeddingIndex index, EmbeddingService embeddings,
                   TriageEngine engine, Incidents incidents, @Value("${triage.strategy}") TriageEngine.Strategy strategy) {
        this.json = json;
        this.store = store;
        this.index = index;
        this.embeddings = embeddings;
        this.engine = engine;
        this.incidents = incidents;
        this.strategy = strategy;
    }

    @RabbitListener(queues = RabbitConfig.TRIAGE_QUEUE)
    void consume(Message message) {
        var job = job(message);
        var retry = RetrySynchronizationManager.getContext();
        boolean resume = Boolean.TRUE.equals(message.getMessageProperties().getRedelivered())
                || (retry != null && retry.getRetryCount() > 0);
        var input = store.claim(job.request(), job.claim(), resume).orElse(null);
        if (input == null) return;

        long started = System.nanoTime();
        long id = job.request().ticketId();
        try {
            index.pendingDocument(id).ifPresent(document ->
                    index.storeIfCurrent(document, embeddings.embedDocument(document.title(), document.description())));
        } catch (RuntimeException unavailable) {
            log.warn("Could not generate embedding for ticket {} ({})", id, unavailable.getClass().getSimpleName());
        }
        var evidence = engine.evidence(input.title(), input.description(), index.vector(id).orElse(null), id, strategy, false, input.impact());
        var decision = engine.decide(evidence, strategy, incidents.detected(id));
        if (decision == null) throw new IllegalStateException("No triage strategy was available");
        if (store.finish(job.request(), job.claim(), strategy, decision, (int) ((System.nanoTime() - started) / 1_000_000))) {
            log.info("Triaged ticket {} in run {}", id, job.request().run());
        }
    }

    @RabbitListener(queues = RabbitConfig.TRIAGE_DLQ)
    void failed(Message message) {
        try {
            var job = job(message);
            store.fail(job.request(), job.claim());
            log.warn("Triage stopped retrying ticket {} in run {}", job.request().ticketId(), job.request().run());
        } catch (AmqpRejectAndDontRequeueException invalid) {
            log.warn("Discarding an invalid triage message");
        }
    }

    private Job job(Message message) {
        try {
            var request = json.readValue(message.getBody(), TriageRequested.class);
            String claim = message.getMessageProperties().getMessageId();
            if (request == null || request.ticketId() <= 0 || request.run() < 0) throw new IllegalArgumentException();
            // A message without an ID still needs the same claim after broker redelivery or dead lettering.
            return new Job(request, claim == null ? UUID.nameUUIDFromBytes(message.getBody()) : UUID.fromString(claim));
        } catch (IOException | IllegalArgumentException invalid) {
            throw new AmqpRejectAndDontRequeueException("Invalid triage message");
        }
    }

    private record Job(TriageRequested request, UUID claim) {}
}
