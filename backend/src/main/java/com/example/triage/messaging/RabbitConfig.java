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
    static final String TRIAGE_DLQ = "ticket.triage.dlq";
    static final String EMBED_QUEUE = "ticket.embed";
    static final String EMBED_REQUESTED = "ticket.embed.requested";
    static final String ARTICLE_EMBED_QUEUE = "article.embed";
    static final String ARTICLE_EMBED_REQUESTED = "article.embed.requested";

    @Bean
    Declarables ticketTopology() {
        var events = new TopicExchange(EVENTS);
        var deadLetters = new DirectExchange("ticket.dlx");
        var triage = QueueBuilder.durable(TRIAGE_QUEUE)
                .deadLetterExchange(deadLetters.getName())
                .deadLetterRoutingKey(TRIAGE_DLQ)
                .build();
        var embed = QueueBuilder.durable(EMBED_QUEUE)
                .deadLetterExchange(deadLetters.getName())
                .deadLetterRoutingKey("ticket.embed.dlq")
                .build();
        var triageDeadLetters = QueueBuilder.durable(TRIAGE_DLQ).build();
        var embedDeadLetters = QueueBuilder.durable("ticket.embed.dlq").build();
        var articleDeadLetters = QueueBuilder.durable("article.embed.dlq").build();
        var articles = QueueBuilder.durable(ARTICLE_EMBED_QUEUE)
                .deadLetterExchange(deadLetters.getName()).deadLetterRoutingKey(articleDeadLetters.getName()).build();

        return new Declarables(events, deadLetters, triage, embed, triageDeadLetters, embedDeadLetters, articles, articleDeadLetters,
                BindingBuilder.bind(triage).to(events).with(CREATED),
                BindingBuilder.bind(embed).to(events).with(EMBED_REQUESTED),
                BindingBuilder.bind(articles).to(events).with(ARTICLE_EMBED_REQUESTED),
                BindingBuilder.bind(articleDeadLetters).to(deadLetters).with(articleDeadLetters.getName()),
                BindingBuilder.bind(triageDeadLetters).to(deadLetters).with(triageDeadLetters.getName()),
                BindingBuilder.bind(embedDeadLetters).to(deadLetters).with(embedDeadLetters.getName()));
    }
}
