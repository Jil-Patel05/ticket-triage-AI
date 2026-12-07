package com.example.triage.config;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public final class PeerRateLimit {
    private static final long WINDOW = TimeUnit.MINUTES.toNanos(1);
    private static final int MAX_PEERS = 10_000;

    private final Map<String, Integer> attempts = new HashMap<>();
    private final int limit;
    private long windowStarted = System.nanoTime();

    public PeerRateLimit(int limit) {
        this.limit = limit;
    }

    // Use the socket peer. Nginx also limits individual clients before proxying.
    public synchronized void reserve(String peer) {
        long now = System.nanoTime();
        if (now - windowStarted >= WINDOW) {
            attempts.clear();
            windowStarted = now;
        }
        int count = attempts.getOrDefault(peer, 0);
        if (count >= limit || (count == 0 && attempts.size() >= MAX_PEERS)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many attempts. Try again in one minute.");
        }
        attempts.put(peer, count + 1);
    }
}
