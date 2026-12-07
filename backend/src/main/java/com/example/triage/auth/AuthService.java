package com.example.triage.auth;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("api")
class AuthService {
    private final UserDirectory users;
    private final PasswordEncoder passwords;
    private final JwtSessions sessions;
    private final String dummyHash;
    private final int maxAttempts;

    AuthService(UserDirectory users, PasswordEncoder passwords, JwtSessions sessions,
                @Value("${LOGIN_MAX_ATTEMPTS:5}") int maxAttempts) {
        if (maxAttempts < 1) throw new IllegalArgumentException("LOGIN_MAX_ATTEMPTS must be positive");
        this.users = users;
        this.passwords = passwords;
        this.sessions = sessions;
        this.maxAttempts = maxAttempts;
        this.dummyHash = passwords.encode("unused-password");
    }

    // Serialize attempts for the same account and persist the counter when login returns an error.
    @Transactional(noRollbackFor = ResponseStatusException.class)
    Session login(String email, String password) {
        var account = users.lockByEmail(normalizeEmail(email)).orElse(null);
        String hash = account == null ? dummyHash : account.passwordHash();
        boolean matches = matches(password, hash);
        if (account == null) throw badCredentials();
        long id = account.user().id();
        var now = OffsetDateTime.now(ZoneOffset.UTC);
        if (account.lockedUntil() != null && account.lockedUntil().isAfter(now)) {
            // Reveal a lockout only to someone who knows the account password.
            if (!matches) throw badCredentials();
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many attempts. Try again in 15 minutes.");
        }
        if (!matches) {
            int failures = account.lockedUntil() == null ? account.failedLogins() + 1 : 1;
            users.setLoginAttempts(id, failures, failures >= maxAttempts ? now.plusMinutes(15) : null);
            throw badCredentials();
        }
        if (account.failedLogins() > 0) users.setLoginAttempts(id, 0, null);
        return session(account.user());
    }

    @Transactional
    Session register(String fullName, String email, String password) {
        long id = users.register(normalizeEmail(email), fullName.strip(), encode(password))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "That email is already registered."));
        return session(users.findById(id).orElseThrow());
    }

    @Transactional
    AccountProfile changeName(long id, String fullName) {
        users.setName(id, fullName.strip());
        return AccountProfile.of(users.findById(id).orElseThrow());
    }

    @Transactional
    void changePassword(long id, String currentPassword, String newPassword) {
        var account = users.lockById(id).orElseThrow();
        if (!matches(currentPassword, account.passwordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password is incorrect.");
        }
        users.setPassword(id, encode(newPassword));
    }

    private Session session(SignedInUser user) {
        return new Session(sessions.issue(user), AccountProfile.of(user));
    }

    private boolean matches(String password, String hash) {
        return password.getBytes(StandardCharsets.UTF_8).length <= 72 && passwords.matches(password, hash);
    }

    private String encode(String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use a password of at most 72 UTF-8 bytes.");
        }
        return passwords.encode(password);
    }

    private String normalizeEmail(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    private ResponseStatusException badCredentials() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Email or password is incorrect.");
    }

    public record Session(String token, AccountProfile user) {}
}
