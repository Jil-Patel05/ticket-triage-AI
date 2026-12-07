package com.example.triage.config;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.fasterxml.jackson.dataformat.csv.CsvMapper;
import com.fasterxml.jackson.dataformat.csv.CsvSchema;
import java.io.IOException;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("api")
@Order(0)
class DemoDataSeeder implements ApplicationRunner {
    private static final List<DemoTeam> TEAMS = List.of(
            new DemoTeam("Identity and Access", "identity", "Priya Shah", "Ravi Mehta", "Anika Rao"),
            new DemoTeam("Billing", "billing", "Elena Park", "Mateo Flores", "Nina Patel"),
            new DemoTeam("Engineering", "engineering", "Sam Okafor", "Mia Chen", "Owen Silva"),
            new DemoTeam("SRE and Infrastructure", "sre", "Lina Novak", "Hugo Costa", "Zara Ahmed"),
            new DemoTeam("Customer Support", "support", "Avery Reed", "Noor Khan", "Theo Martin"));

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final String password;

    DemoDataSeeder(JdbcTemplate jdbc, PasswordEncoder passwords, @Value("${DEMO_PASSWORD:Passw0rd!}") String password) {
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.password = password;
    }

    @Override
    @Transactional(rollbackFor = IOException.class)
    public void run(ApplicationArguments args) throws IOException {
        seedAccounts();
        // Keep the empty check and import atomic if two API processes start together.
        jdbc.execute("LOCK TABLE tickets IN SHARE ROW EXCLUSIVE MODE");
        if (Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM tickets)", Boolean.class))) return;

        try (var stream = new ClassPathResource("data/seed_tickets.csv").getInputStream();
             var rows = new CsvMapper().readerFor(SeedTicket.class).with(CsvSchema.emptySchema().withHeader())
                     .<SeedTicket>readValues(stream)) {
            insertTickets(rows.readAll());
        }
    }

    private void seedAccounts() {
        var existing = new HashSet<>(jdbc.queryForList("SELECT email FROM users", String.class));
        insertAccount(existing, "admin@acmecloud.test", "Jordan Lee", "ADMIN", null);
        insertAccount(existing, "ravi@customer.test", "Ravi Kumar", "REQUESTER", null);
        insertAccount(existing, "anu@customer.test", "Anu Iyer", "REQUESTER", null);
        insertAccount(existing, "sam@customer.test", "Sam Taylor", "REQUESTER", null);
        for (DemoTeam team : TEAMS) {
            Short teamId = jdbc.queryForObject("SELECT id FROM teams WHERE name = ?", Short.class, team.name());
            insertAccount(existing, "lead." + team.slug() + "@acmecloud.test", team.lead(), "TEAM_LEAD", teamId);
            insertAccount(existing, "agent." + team.slug() + "@acmecloud.test", team.agent(), "AGENT", teamId);
            insertAccount(existing, "agent2." + team.slug() + "@acmecloud.test", team.secondAgent(), "AGENT", teamId);
        }
    }

    private void insertAccount(HashSet<String> existing, String email, String name, String role, Short teamId) {
        if (existing.contains(email)) return;
        jdbc.update("""
                INSERT INTO users (email, password_hash, full_name, role, team_id, is_available)
                VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (email) DO NOTHING
                """, email, passwords.encode(password), name, role, teamId, !role.equals("REQUESTER"));
    }

    private void insertTickets(List<SeedTicket> tickets) {
        var now = OffsetDateTime.now(ZoneOffset.UTC);
        var counts = jdbc.batchUpdate("""
                INSERT INTO tickets (title, description, status, category_id, priority, is_urgent, team_id,
                                     assignee_id, routing_source, is_labeled, resolution_notes, resolved_at,
                                     source, created_at, updated_at)
                SELECT ?, ?, ?, c.id, ?, ?, c.default_team_id,
                       CASE WHEN ? THEN (SELECT min(u.id) FROM users u
                                        WHERE u.team_id = c.default_team_id AND u.role = 'AGENT') END,
                       'HUMAN', true, ?, ?, 'SEED', ?, ?
                FROM categories c WHERE c.code = ?
                """, tickets, 100, (statement, ticket) -> {
            boolean resolved = ticket.resolutionNotes() != null && !ticket.resolutionNotes().isBlank();
            boolean assigned = !resolved && (ticket.id() / 8) % 4 == 3;
            var createdAt = now.minusMinutes(30L + ticket.id() * 37L);
            var updatedAt = resolved ? createdAt.plusMinutes(25) : createdAt;
            statement.setString(1, ticket.title());
            statement.setString(2, ticket.description());
            statement.setString(3, resolved ? "RESOLVED" : assigned ? "IN_PROGRESS" : "ROUTED");
            statement.setString(4, ticket.priority());
            statement.setBoolean(5, ticket.isUrgent());
            statement.setBoolean(6, assigned);
            statement.setString(7, resolved ? ticket.resolutionNotes() : null);
            if (resolved) statement.setObject(8, updatedAt);
            else statement.setNull(8, Types.TIMESTAMP_WITH_TIMEZONE);
            statement.setObject(9, createdAt);
            statement.setObject(10, updatedAt);
            statement.setString(11, ticket.category());
        });
        for (int[] batch : counts) {
            for (int count : batch) {
                if (count == 0) throw new IllegalStateException("A seed ticket refers to an unknown category");
            }
        }
    }

    private record DemoTeam(String name, String slug, String lead, String agent, String secondAgent) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    private record SeedTicket(int id, String title, String description, String category, String priority,
                              boolean isUrgent, String resolutionNotes) {}
}
