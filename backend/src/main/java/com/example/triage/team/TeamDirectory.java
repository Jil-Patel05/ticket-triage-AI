package com.example.triage.team;

import com.example.triage.auth.SignedInUser;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Repository
@Profile("api")
public class TeamDirectory {
    private final JdbcClient jdbc;

    public TeamDirectory(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<Team> teams() {
        return jdbc.sql("SELECT id, name FROM teams ORDER BY name").query(Team.class).list();
    }

    public List<Category> categories() {
        return jdbc.sql("SELECT id, code, name, default_team_id FROM categories ORDER BY name")
                .query(Category.class).list();
    }

    @Transactional
    public Category changeMapping(short id, short teamId, SignedInUser user) {
        if (user.role() != SignedInUser.Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only administrators can change category mappings.");
        }
        if (jdbc.sql("SELECT id FROM teams WHERE id = :teamId").param("teamId", teamId).query(Short.class).optional().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "This team could not be found.");
        }
        return jdbc.sql("""
                UPDATE categories SET default_team_id = :teamId WHERE id = :id
                RETURNING id, code, name, default_team_id
                """).param("teamId", teamId).param("id", id).query(Category.class).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "This category could not be found."));
    }

    public List<Member> members(short teamId) {
        return jdbc.sql("""
                SELECT u.id, u.full_name, u.is_available AS available,
                       COUNT(t.id) FILTER (WHERE t.status = 'IN_PROGRESS') AS open_tickets
                FROM users u LEFT JOIN tickets t ON t.assignee_id = u.id
                WHERE u.team_id = :teamId
                GROUP BY u.id ORDER BY open_tickets, u.full_name
                """).param("teamId", teamId).query(Member.class).list();
    }

    public List<Assignee> assignees(List<Long> ids) {
        if (ids.isEmpty()) return List.of();
        return jdbc.sql("SELECT id, full_name FROM users WHERE id IN (:ids)").param("ids", ids)
                .query(Assignee.class).list();
    }

    public record Team(short id, String name) {}
    public record Category(short id, String code, String name, short defaultTeamId) {}
    public record Member(long id, String fullName, boolean available, long openTickets) {}
    public record Assignee(long id, String fullName) {}
}
