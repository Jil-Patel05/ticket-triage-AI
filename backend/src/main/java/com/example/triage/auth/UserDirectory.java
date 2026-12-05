package com.example.triage.auth;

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
                   t.name AS team_name
            FROM users u LEFT JOIN teams t ON t.id = u.team_id
            """;
    private static final RowMapper<Account> ACCOUNT = (row, number) -> new Account(
            new SignedInUser(row.getLong("id"), row.getString("email"), row.getString("full_name"),
                    SignedInUser.Role.valueOf(row.getString("role")), row.getObject("team_id", Short.class),
                    row.getString("team_name"), row.getBoolean("is_available")),
            row.getString("password_hash"));

    private final JdbcClient jdbc;

    UserDirectory(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Optional<Account> findByEmail(String email) {
        return jdbc.sql(SELECT + " WHERE u.email = :email").param("email", email).query(ACCOUNT).optional();
    }

    Optional<SignedInUser> findById(long id) {
        return jdbc.sql(SELECT + " WHERE u.id = :id").param("id", id).query(ACCOUNT).optional().map(Account::user);
    }

    void setAvailability(long id, boolean available) {
        jdbc.sql("UPDATE users SET is_available = :available WHERE id = :id")
                .param("id", id).param("available", available).update();
    }

    record Account(SignedInUser user, String passwordHash) {}
}
