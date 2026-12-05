package com.example.triage.auth;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("api")
class JwtSessions {
    private final SecretKey key;

    JwtSessions(@Value("${JWT_SECRET:}") String secret) {
        // An ephemeral key keeps the default local setup free of shared signing secrets.
        key = secret.isBlank() ? Jwts.SIG.HS256.key().build() : Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    String issue(SignedInUser user) {
        Instant now = Instant.now();
        return Jwts.builder().subject(Long.toString(user.id())).issuer("ticket-triage")
                .issuedAt(Date.from(now)).expiration(Date.from(now.plus(8, ChronoUnit.HOURS)))
                .signWith(key).compact();
    }

    long userId(String token) {
        return Long.parseLong(Jwts.parser().verifyWith(key).requireIssuer("ticket-triage").build()
                .parseSignedClaims(token).getPayload().getSubject());
    }
}
