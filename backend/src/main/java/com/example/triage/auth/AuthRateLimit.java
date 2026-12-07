package com.example.triage.auth;

import com.example.triage.config.PeerRateLimit;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("api")
class AuthRateLimit {
    private final PeerRateLimit logins = new PeerRateLimit(120);
    private final PeerRateLimit registrations = new PeerRateLimit(30);

    void login(String peer) {
        logins.reserve(peer);
    }

    void register(String peer) {
        registrations.reserve(peer);
    }
}
