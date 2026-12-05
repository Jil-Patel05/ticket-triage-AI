package com.example.triage.messaging;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("worker")
class HelloConsumer {
    private static final Logger log = LoggerFactory.getLogger(HelloConsumer.class);

    @RabbitListener(queues = RabbitConfig.TRIAGE_QUEUE)
    public void consume(String message) {
        if (!"hello".equals(message)) {
            throw new AmqpRejectAndDontRequeueException("Unsupported Phase 0 message");
        }
        log.info("Consumed hello message from {}", RabbitConfig.TRIAGE_QUEUE);
    }
}
