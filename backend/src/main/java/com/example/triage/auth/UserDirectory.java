package com.example.triage.auth;

import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.Optional;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("api")
class UserDirectory {
    private static final String SELECT = """
            SELECT u.id, u.email, u.password_hash, u.full_name, u.role, u.team_id, u.is_available,
                   u.failed_logins, u.locked_until, t.name AS team_name
            FROM users u LEFT JOIN teams t ON t.id = u.team_id
            """;
    private static final RowMapper<Account> ACCOUNT = (row, number) -> new Account(
            new SignedInUser(row.getLong("id"), row.getString("email"), row.getString("full_name"),
                    SignedInUser.Role.valueOf(row.getString("role")), row.getObject("team_id", Short.class),
                    row.getString("team_name"), row.getBoolean("is_available")),
            row.getString("password_hash"), row.getInt("failed_logins"),
            row.getObject("locked_until", OffsetDateTime.class));

    private final JdbcClient jdbc;

    UserDirectory(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Optional<Account> lockByEmail(String email) {
        return jdbc.sql(SELECT + " WHERE u.email = :email FOR UPDATE OF u")
                .param("email", email).query(ACCOUNT).optional();
    }

    Optional<SignedInUser> findById(long id) {
        return jdbc.sql(SELECT + " WHERE u.id = :id").param("id", id).query(ACCOUNT).optional().map(Account::user);
    }

    Optional<Account> lockById(long id) {
        return jdbc.sql(SELECT + " WHERE u.id = :id FOR UPDATE OF u").param("id", id).query(ACCOUNT).optional();
    }

    Optional<Long> register(String email, String fullName, String hash) {
        return jdbc.sql("""
                INSERT INTO users (email, full_name, password_hash, role, is_available)
                VALUES (:email, :fullName, :hash, 'REQUESTER', FALSE)
                ON CONFLICT (email) DO NOTHING RETURNING id
                """).param("email", email).param("fullName", fullName).param("hash", hash).query(Long.class).optional();
    }

    void setLoginAttempts(long id, int failures, OffsetDateTime lockedUntil) {
        jdbc.sql("UPDATE users SET failed_logins = :failures, locked_until = :lockedUntil WHERE id = :id")
                .param("id", id).param("failures", failures)
                .param("lockedUntil", lockedUntil, Types.TIMESTAMP_WITH_TIMEZONE).update();
    }

    void setName(long id, String fullName) {
        jdbc.sql("UPDATE users SET full_name = :fullName WHERE id = :id")
                .param("id", id).param("fullName", fullName).update();
    }

    void setPassword(long id, String hash) {
        jdbc.sql("UPDATE users SET password_hash = :hash, failed_logins = 0, locked_until = NULL WHERE id = :id")
                .param("id", id).param("hash", hash).update();
    }

    void setAvailability(long id, boolean available) {
        jdbc.sql("UPDATE users SET is_available = :available WHERE id = :id")
                .param("id", id).param("available", available).update();
    }

    record Account(SignedInUser user, String passwordHash, int failedLogins, OffsetDateTime lockedUntil) {}
}
