package com.example.triage.ticket;

import jakarta.validation.Valid;
import java.util.concurrent.TimeUnit;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Profile("api")
class PublicTicketController {
    private static final long WINDOW = TimeUnit.MINUTES.toNanos(1);
    private static final int LIMIT = 60;

    private final TicketService tickets;
    private long windowStarted = System.nanoTime();
    private int submissions;

    PublicTicketController(TicketService tickets) {
        this.tickets = tickets;
    }

    @PostMapping("/api/public/tickets")
    @ResponseStatus(HttpStatus.CREATED)
    Receipt submit(@Valid @RequestBody TicketInput input) {
        reserveSubmission();
        return new Receipt(tickets.submit(input));
    }

    // A shared limit protects this local single-API deployment without trusting forwarded client headers.
    private synchronized void reserveSubmission() {
        long now = System.nanoTime();
        if (now - windowStarted >= WINDOW) {
            windowStarted = now;
            submissions = 0;
        }
        if (submissions >= LIMIT) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Try submitting again in one minute.");
        }
        submissions++;
    }

    record Receipt(long id) {}
}
