package com.example.triage.auth;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
@Profile("api")
class AuthRateLimit {
    private static final long WINDOW = TimeUnit.MINUTES.toNanos(1);
    private static final int MAX_PEERS = 10_000;

    private final Map<String, Integer> logins = new HashMap<>();
    private final Map<String, Integer> registrations = new HashMap<>();
    private long windowStarted = System.nanoTime();

    void login(String peer) {
        reserve(logins, peer, 120);
    }

    void register(String peer) {
        reserve(registrations, peer, 30);
    }

    // The API uses the socket peer. Nginx also limits individual clients before proxying.
    private synchronized void reserve(Map<String, Integer> attempts, String peer, int limit) {
        long now = System.nanoTime();
        if (now - windowStarted >= WINDOW) {
            logins.clear();
            registrations.clear();
            windowStarted = now;
        }
        int count = attempts.getOrDefault(peer, 0);
        if (count >= limit || (count == 0 && attempts.size() >= MAX_PEERS)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many attempts. Try again in one minute.");
        }
        attempts.put(peer, count + 1);
    }
}
