package com.example.triage.messaging;

import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Declarables;
import org.springframework.amqp.core.DirectExchange;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class RabbitConfig {
    static final String EVENTS = "ticket.events";
    static final String TRIAGE_QUEUE = "ticket.triage";
    static final String CREATED = "ticket.created";

    @Bean
    Declarables ticketTopology() {
        var events = new TopicExchange(EVENTS);
        var deadLetters = new DirectExchange("ticket.dlx");
        var triage = QueueBuilder.durable(TRIAGE_QUEUE)
                .deadLetterExchange(deadLetters.getName())
                .deadLetterRoutingKey("ticket.triage.dlq")
                .build();
        var embed = QueueBuilder.durable("ticket.embed")
                .deadLetterExchange(deadLetters.getName())
                .deadLetterRoutingKey("ticket.embed.dlq")
                .build();
        var triageDeadLetters = QueueBuilder.durable("ticket.triage.dlq").build();
        var embedDeadLetters = QueueBuilder.durable("ticket.embed.dlq").build();

        return new Declarables(events, deadLetters, triage, embed, triageDeadLetters, embedDeadLetters,
                BindingBuilder.bind(triage).to(events).with(CREATED),
                BindingBuilder.bind(embed).to(events).with("ticket.embed.requested"),
                BindingBuilder.bind(triageDeadLetters).to(deadLetters).with(triageDeadLetters.getName()),
                BindingBuilder.bind(embedDeadLetters).to(deadLetters).with(embedDeadLetters.getName()));
    }
}
