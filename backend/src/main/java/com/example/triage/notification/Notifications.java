package com.example.triage.notification;

import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("api")
public class Notifications {
    private final JdbcClient jdbc;

    Notifications(JdbcClient jdbc) { this.jdbc = jdbc; }

    public void requester(long id, Kind kind, String actorName) {
        String message = switch (kind) {
            case AGENT_REPLIED -> actorName.strip().split("\\s+", 2)[0] + " replied to #" + id;
            case WAITING_ON_YOU -> "#" + id + " is waiting for you";
            case RESOLVED -> "#" + id + " was resolved";
            default -> throw new IllegalArgumentException("Invalid requester notification");
        };
        jdbc.sql("""
                INSERT INTO notifications (user_id, ticket_id, type, message)
                SELECT requester_id, id, :type, :message FROM tickets
                WHERE id = :ticket AND requester_id IS NOT NULL
                """).param("type", kind.name()).param("message", message).param("ticket", id).update();
    }

    public void support(long id, Kind kind) {
        String message = switch (kind) {
            case CUSTOMER_REPLIED -> "Customer replied to #" + id;
            case REOPENED -> "Customer reopened #" + id;
            case CANCELLED -> "Customer cancelled #" + id;
            default -> throw new IllegalArgumentException("Invalid support notification");
        };
        jdbc.sql("""
                INSERT INTO notifications (user_id, ticket_id, type, message)
                SELECT u.id, t.id, :type, :message FROM tickets t JOIN users u
                    ON (u.id = t.assignee_id AND u.role IN ('AGENT', 'TEAM_LEAD', 'ADMIN')) OR
                        (t.assignee_id IS NULL AND u.team_id = t.team_id AND u.role = 'TEAM_LEAD')
                WHERE t.id = :ticket
                """).param("type", kind.name()).param("message", message).param("ticket", id).update();
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    Feed feed(long user) {
        long unread = jdbc.sql("SELECT count(*) FROM notifications WHERE user_id = :user AND read_at IS NULL")
                .param("user", user).query(Long.class).single();
        var items = jdbc.sql("""
                SELECT id, ticket_id, type, message, read_at, created_at
                FROM notifications WHERE user_id = :user ORDER BY created_at DESC, id DESC LIMIT 20
                """).param("user", user).query(Item.class).list();
        return new Feed(items, unread);
    }

    void markRead(long user, long id) {
        int count = jdbc.sql("""
                UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = :id AND user_id = :user
                """).param("id", id).param("user", user).update();
        if (count == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "We could not find that notification.");
    }

    void markAllRead(long user) {
        jdbc.sql("UPDATE notifications SET read_at = now() WHERE user_id = :user AND read_at IS NULL")
                .param("user", user).update();
    }

    public enum Kind { AGENT_REPLIED, WAITING_ON_YOU, RESOLVED, CUSTOMER_REPLIED, REOPENED, CANCELLED }
    record Feed(List<Item> items, long unreadCount) {}
    record Item(long id, Long ticketId, Kind type, String message, OffsetDateTime readAt, OffsetDateTime createdAt) {}
}
