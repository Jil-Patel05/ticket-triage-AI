package com.example.triage.comment;

import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("api")
public class ConversationStore {
    private final JdbcClient jdbc;

    ConversationStore(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void setActor(long actorId) {
        jdbc.sql("SELECT set_config('triage.actor_id', :actor, true)")
                .param("actor", Long.toString(actorId)).query(String.class).single();
    }

    // Call within the same transaction that locks the ticket and applies any workflow change.
    public void add(long ticketId, long actorId, String body, Visibility visibility) {
        var saved = jdbc.sql("""
                INSERT INTO ticket_comments (ticket_id, author_id, body, visibility, created_at)
                VALUES (:ticket, :author, :body, :visibility, clock_timestamp())
                RETURNING id, created_at
                """).param("ticket", ticketId).param("author", actorId).param("body", body.strip())
                .param("visibility", visibility.name()).query(SavedComment.class).single();
        jdbc.sql("""
                INSERT INTO ticket_events (ticket_id, type, actor_id, customer_visible, data, created_at)
                VALUES (:ticket, 'COMMENT_ADDED', :author, :isPublic, jsonb_build_object('commentId', :comment), :at)
                """).param("ticket", ticketId).param("author", actorId).param("isPublic", visibility == Visibility.PUBLIC)
                .param("comment", saved.id()).param("at", saved.createdAt()).update();
        if (visibility == Visibility.PUBLIC) {
            jdbc.sql("""
                    UPDATE tickets SET last_public_activity_at = GREATEST(last_public_activity_at, :at)
                    WHERE id = :ticket
                    """).param("at", saved.createdAt()).param("ticket", ticketId).update();
        }
    }

    public List<StaffEntry> staffTimeline(long ticketId) {
        return jdbc.sql("""
                SELECT e.id, e.created_at AS at, e.type, u.full_name AS author, c.body, c.visibility,
                       e.data->>'from' AS from_status, e.data->>'to' AS to_status
                FROM ticket_events e
                LEFT JOIN users u ON u.id = e.actor_id
                LEFT JOIN ticket_comments c ON c.id = (e.data->>'commentId')::bigint AND c.ticket_id = e.ticket_id
                WHERE e.ticket_id = :ticket
                ORDER BY e.created_at, e.id
                """).param("ticket", ticketId).query(StaffEntry.class).list();
    }

    public enum Visibility { PUBLIC, INTERNAL }
    public record StaffEntry(long id, OffsetDateTime at, String type, String author, String body, Visibility visibility,
                             String fromStatus, String toStatus) {}
    private record SavedComment(long id, OffsetDateTime createdAt) {}
}
