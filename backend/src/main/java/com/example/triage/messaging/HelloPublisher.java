package com.example.triage.messaging;

import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("api")
class HelloPublisher implements ApplicationRunner {
    private final RabbitTemplate rabbit;

    HelloPublisher(RabbitTemplate rabbit) {
        this.rabbit = rabbit;
    }

    @Override
    public void run(ApplicationArguments args) {
        rabbit.convertAndSend(RabbitConfig.EVENTS, RabbitConfig.CREATED, "hello");
    }
}
