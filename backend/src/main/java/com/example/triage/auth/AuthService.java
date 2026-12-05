package com.example.triage.auth;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("api")
class AuthService {
    private final UserDirectory users;
    private final PasswordEncoder passwords;
    private final JwtSessions sessions;
    private final String dummyHash;

    AuthService(UserDirectory users, PasswordEncoder passwords, JwtSessions sessions) {
        this.users = users;
        this.passwords = passwords;
        this.sessions = sessions;
        this.dummyHash = passwords.encode("unused-password");
    }

    Session login(String email, String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Check your email and password.");
        }
        var account = users.findByEmail(email.strip().toLowerCase(Locale.ROOT)).orElse(null);
        String hash = account == null ? dummyHash : account.passwordHash();
        if (!passwords.matches(password, hash) || account == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Check your email and password.");
        }
        return new Session(sessions.issue(account.user()), account.user());
    }

    public record Session(String token, SignedInUser user) {}
}
