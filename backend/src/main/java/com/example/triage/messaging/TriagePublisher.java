package com.example.triage.messaging;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpException;
import org.springframework.amqp.core.MessageBuilder;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@Profile("api")
class TriagePublisher {
    private static final Logger log = LoggerFactory.getLogger(TriagePublisher.class);
    private final JdbcClient jdbc;
    private final RabbitTemplate rabbit;
    private final ObjectMapper json;

    TriagePublisher(JdbcClient jdbc, RabbitTemplate rabbit, ObjectMapper json) {
        this.jdbc = jdbc;
        this.rabbit = rabbit;
        this.json = json;
    }

    @TransactionalEventListener
    void afterCommit(TriageRequested request) {
        publish(request);
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 10_000)
    void recoverStalledTickets() {
        jdbc.sql("""
                UPDATE tickets SET status='TRIAGE_FAILED', triage_claim=NULL, updated_at=now(),
                    triage_error='Triage timed out. Run triage again or set the ticket fields yourself.'
                WHERE status='TRIAGING' AND updated_at < now() - interval '5 minutes'
                """).update();
        for (var request : jdbc.sql("""
                SELECT id AS ticket_id, triage_run AS run FROM tickets
                WHERE status='NEW' AND updated_at < now() - interval '2 minutes'
                ORDER BY updated_at LIMIT 100
                """).query(TriageRequested.class).list()) {
            if (!publish(request)) break;
        }
    }

    private boolean publish(TriageRequested request) {
        var message = MessageBuilder.withBody(json.valueToTree(request).toString().getBytes(StandardCharsets.UTF_8))
                .setContentType("application/json").setDeliveryMode(MessageDeliveryMode.PERSISTENT)
                .setMessageId(UUID.randomUUID().toString()).build();
        try {
            rabbit.send(RabbitConfig.EVENTS, RabbitConfig.CREATED, message);
            return true;
        } catch (AmqpException unavailable) {
            log.warn("Could not queue triage for ticket {}. The sweeper can retry it.", request.ticketId());
            return false;
        }
    }
}
