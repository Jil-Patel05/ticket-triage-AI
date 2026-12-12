package com.example.triage.portal;

import com.example.triage.attachment.Attachments;
import com.example.triage.auth.SignedInUser;
import com.example.triage.comment.ConversationStore;
import com.example.triage.comment.ConversationStore.Visibility;
import com.example.triage.messaging.TriageRequested;
import com.example.triage.notification.Notifications;
import com.example.triage.notification.Notifications.Kind;
import com.example.triage.portal.PortalRequestView.*;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("api")
class PortalRequests {
    private static final String OPEN = "t.status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED')";
    private static final String WAITING = "t.status = 'WAITING_ON_CUSTOMER'";
    private static final String RESOLVED = "t.status IN ('RESOLVED', 'CLOSED')";
    private static final List<CustomerStatus> STEPS = List.of(
            CustomerStatus.RECEIVED, CustomerStatus.WITH_TEAM, CustomerStatus.IN_PROGRESS, CustomerStatus.RESOLVED);
    private static final String PUBLIC_ACTIVITY = """
            FROM ticket_events e
            JOIN tickets owner ON owner.id = e.ticket_id AND owner.requester_id = :requester
            LEFT JOIN ticket_comments c ON c.id = (e.data->>'commentId')::bigint
                AND c.ticket_id = e.ticket_id AND c.visibility = 'PUBLIC'
            LEFT JOIN users u ON u.id = c.author_id
            WHERE e.ticket_id = :id AND e.customer_visible
                AND (e.type IN ('CREATED', 'STATUS_CHANGED', 'RESOLVED', 'CANCELLED', 'CLOSED', 'REOPENED', 'RATED')
                    OR (e.type = 'COMMENT_ADDED' AND c.id IS NOT NULL))
            """;
    private final JdbcClient jdbc;
    private final ConversationStore conversation;
    private final ApplicationEventPublisher events;
    private final Attachments attachments;
    private final Notifications notifications;
    private final int reopenDays;

    PortalRequests(JdbcClient jdbc, ConversationStore conversation, ApplicationEventPublisher events,
                   Attachments attachments, Notifications notifications, @Value("${REOPEN_DAYS:14}") int reopenDays) {
        if (reopenDays < 1 || reopenDays > 3650) throw new IllegalArgumentException("REOPEN_DAYS must be 1–3650.");
        this.jdbc = jdbc;
        this.conversation = conversation;
        this.events = events;
        this.attachments = attachments;
        this.notifications = notifications;
        this.reopenDays = reopenDays;
    }

    @Transactional
    Receipt create(SignedInUser user, String title, String description, Impact impact, UUID submissionKey, List<Long> files) {
        var inserted = jdbc.sql("""
                INSERT INTO tickets (title, description, requester_id, requester_name, requester_email, impact, submission_key)
                VALUES (:title, :description, :owner, :name, :email, :impact, :key)
                ON CONFLICT ON CONSTRAINT tickets_requester_submission_key DO NOTHING
                RETURNING id AS ticket_id, triage_run AS run
                """).param("title", title.strip()).param("description", description.strip())
                .param("owner", user.id()).param("name", user.fullName()).param("email", user.email())
                .param("impact", impact == null ? null : impact.name(), Types.VARCHAR)
                .param("key", submissionKey, Types.OTHER).query(TriageRequested.class).optional();
        if (inserted.isPresent()) {
            var request = inserted.get();
            attachments.link(user.id(), request.ticketId(), null, files);
            events.publishEvent(request);
            return new Receipt(request.ticketId());
        }
        return new Receipt(jdbc.sql("SELECT id FROM tickets WHERE requester_id = :owner AND submission_key = :key")
                .param("owner", user.id()).param("key", submissionKey).query(Long.class).single());
    }

    Counts counts(long requester) {
        return jdbc.sql("""
                SELECT count(*) FILTER (WHERE %s) AS open, count(*) FILTER (WHERE %s) AS waiting,
                       count(*) FILTER (WHERE %s) AS resolved, count(*) AS all_count
                FROM tickets t WHERE t.requester_id = :requester
                """.formatted(OPEN, WAITING, RESOLVED)).param("requester", requester)
                .query((row, number) -> new Counts(row.getLong(1), row.getLong(2), row.getLong(3), row.getLong(4))).single();
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    Page list(long requester, Tab tab, String search, boolean oldest, int page, int size) {
        String where = """
                WHERE t.requester_id = :requester AND %s
                    AND (:query = '' OR lower(t.title) LIKE :pattern ESCAPE '!' OR t.id::text = :number)
                """.formatted(tab.filter);
        String query = search.strip().toLowerCase(Locale.ROOT);
        String pattern = "%" + literal(query) + "%";
        String number = query.startsWith("#") ? query.substring(1) : query;
        long total = filters("SELECT count(*) FROM tickets t " + where, requester, query, pattern, number)
                .query(Long.class).single();
        String order = (tab == Tab.OPEN ? "(t.status = 'WAITING_ON_CUSTOMER') DESC, " : "") +
                (oldest ? "t.last_public_activity_at, t.id" : "t.last_public_activity_at DESC, t.id DESC");
        var items = filters("""
                SELECT t.id, t.title, t.last_public_activity_at AS updated_at, customer_ticket_status(t.status) AS code,
                       last_activity.type, last_activity.author, last_activity.code AS activity_code
                FROM tickets t
                LEFT JOIN LATERAL (
                    SELECT e.type, CASE WHEN u.role = 'REQUESTER' THEN 'You'
                                         ELSE regexp_replace(u.full_name, '[[:space:]].*', '') END AS author,
                           customer_ticket_status(e.data->>'to') AS code
                    FROM ticket_events e
                    LEFT JOIN ticket_comments c ON c.id = (e.data->>'commentId')::bigint
                        AND c.ticket_id = e.ticket_id AND c.visibility = 'PUBLIC'
                    LEFT JOIN users u ON u.id = c.author_id
                    WHERE e.ticket_id = t.id AND e.customer_visible
                        AND (e.type IN ('CREATED', 'STATUS_CHANGED', 'RESOLVED', 'CANCELLED', 'CLOSED', 'REOPENED', 'RATED')
                            OR (e.type = 'COMMENT_ADDED' AND c.id IS NOT NULL))
                    ORDER BY e.created_at DESC, e.id DESC LIMIT 1
                ) last_activity ON true
                """ + where + " ORDER BY " + order + " LIMIT :size OFFSET :offset", requester, query, pattern, number)
                .param("size", size).param("offset", (long) page * size)
                .query((row, index) -> new Item(row.getLong("id"), row.getString("title"),
                        CustomerStatus.valueOf(row.getString("code")).view(),
                        row.getObject("updated_at", OffsetDateTime.class),
                        activityLabel(row.getString("type"), row.getString("author"), row.getString("activity_code")))).list();
        return new Page(items, page, size, total, (int) Math.ceil((double) total / size));
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    PortalRequestView detail(long requester, long id) {
        var ticket = jdbc.sql("""
                SELECT t.id, t.title, t.description, t.impact, customer_ticket_status(t.status) AS status,
                       t.created_at, t.last_public_activity_at AS updated_at, t.resolved_at,
                       regexp_replace(u.full_name, '[[:space:]].*', '') AS handled_by
                FROM tickets t LEFT JOIN users u ON u.id = t.assignee_id
                WHERE t.id = :id AND t.requester_id = :requester
                """).param("id", id).param("requester", requester).query(OwnedRequest.class).optional()
                .orElseThrow(PortalRequests::missing);
        var events = jdbc.sql("""
                SELECT e.type, e.created_at AS at, customer_ticket_status(e.data->>'to') AS status,
                       CASE WHEN u.role = 'REQUESTER' THEN 'You'
                            ELSE regexp_replace(u.full_name, '[[:space:]].*', '') END AS author,
                       CASE WHEN u.role = 'REQUESTER' THEN 'REQUESTER' WHEN u.id IS NOT NULL THEN 'SUPPORT' END AS role,
                       c.body, c.id AS comment_id
                """ + PUBLIC_ACTIVITY + " ORDER BY e.created_at, e.id").param("id", id).param("requester", requester)
                .query(PublicEvent.class).list();
        var files = attachments.requesterFiles(id, requester);
        var rating = jdbc.sql("""
                SELECT r.rating, r.comment, r.created_at FROM csat_ratings r JOIN tickets t ON t.id = r.ticket_id
                WHERE t.id = :id AND t.requester_id = :requester
                """).param("id", id).param("requester", requester).query(Rating.class).optional().orElse(null);
        return new PortalRequestView(ticket.id(), ticket.title(), ticket.description(), ticket.impact(),
                ticket.status().view(), tracker(ticket, events), ticket.createdAt(), ticket.updatedAt(), ticket.handledBy(),
                actions(ticket.status(), ticket.resolvedAt(), rating),
                files.stream().filter(file -> file.commentId() == null).map(Attachments.LinkedFile::info).toList(),
                events.stream().map(event -> event.view(files)).toList(), rating);
    }

    @Transactional
    void reply(long requester, long id, String body, List<Long> files) {
        var state = lock(requester, id);
        boolean reopening = state.status() == CustomerStatus.RESOLVED;
        if (reopening) {
            requireReopen(state);
            reopenLocked(requester, id);
        } else {
            requireOpen(state.status(), "Replies are closed for this request.");
        }
        long comment = conversation.add(id, requester, body, Visibility.PUBLIC);
        attachments.link(requester, id, comment, files);
        conversation.setActor(requester);
        jdbc.sql("""
                UPDATE tickets SET customer_reply_pending = true,
                    status = CASE WHEN status = 'WAITING_ON_CUSTOMER' THEN 'IN_PROGRESS' ELSE status END,
                    updated_at = CASE WHEN status = 'WAITING_ON_CUSTOMER' THEN now() ELSE updated_at END
                WHERE id = :id AND requester_id = :requester
                """).param("id", id).param("requester", requester).update();
        if (!reopening) notifications.support(id, Kind.CUSTOMER_REPLIED);
    }

    @Transactional
    void cancel(long requester, long id) {
        var status = lock(requester, id).status();
        if (status == CustomerStatus.CANCELLED) return;
        requireOpen(status, "This request can no longer be cancelled.");
        conversation.setActor(requester);
        jdbc.sql("""
                UPDATE tickets SET status = 'CANCELLED', triage_claim = NULL, customer_reply_pending = false, updated_at = now()
                WHERE id = :id AND requester_id = :requester
                """).param("id", id).param("requester", requester).update();
        notifications.support(id, Kind.CANCELLED);
    }

    @Transactional
    void confirm(long requester, long id) {
        var status = lock(requester, id).status();
        if (status == CustomerStatus.CLOSED) return;
        if (status != CustomerStatus.RESOLVED) throw conflict("Only resolved requests can be closed.");
        conversation.setActor(requester);
        jdbc.sql("""
                UPDATE tickets SET status = 'CLOSED', closed_at = now(), updated_at = now()
                WHERE id = :id AND requester_id = :requester
                """).param("id", id).param("requester", requester).update();
    }

    @Transactional
    void reopen(long requester, long id) {
        requireReopen(lock(requester, id));
        reopenLocked(requester, id);
    }

    private void reopenLocked(long requester, long id) {
        conversation.setActor(requester);
        // A request linked before triage can reach resolution without ever getting its own team.
        jdbc.sql("""
                WITH RECURSIVE original(id, duplicate_of_id, team_id) AS (
                    SELECT primary_ticket.id, primary_ticket.duplicate_of_id, primary_ticket.team_id
                    FROM tickets reopened JOIN tickets primary_ticket ON primary_ticket.id = reopened.duplicate_of_id
                    WHERE reopened.id = :id AND reopened.requester_id = :requester AND reopened.team_id IS NULL
                    UNION
                    SELECT parent.id, parent.duplicate_of_id, parent.team_id
                    FROM original child JOIN tickets parent ON parent.id = child.duplicate_of_id
                    WHERE child.team_id IS NULL
                )
                UPDATE tickets SET status = CASE WHEN assignee_id IS NULL THEN 'ROUTED' ELSE 'IN_PROGRESS' END,
                    team_id = COALESCE(team_id, (SELECT team_id FROM original WHERE team_id IS NOT NULL)),
                    reopen_count = reopen_count + 1, closed_at = NULL, resolved_at = NULL,
                    customer_reply_pending = true, updated_at = now()
                WHERE id = :id AND requester_id = :requester
                """).param("id", id).param("requester", requester).update();
        notifications.support(id, Kind.REOPENED);
    }

    @Transactional
    void rate(long requester, long id, int rating, String comment) {
        var status = lock(requester, id).status();
        if (status != CustomerStatus.RESOLVED && status != CustomerStatus.CLOSED) {
            throw conflict("You can rate the support after your request is resolved.");
        }
        int recorded = jdbc.sql("""
                INSERT INTO csat_ratings (ticket_id, rating, comment) VALUES (:id, :rating, :comment)
                ON CONFLICT (ticket_id) DO NOTHING
                """).param("id", id).param("rating", rating)
                .param("comment", comment == null || comment.isBlank() ? null : comment.strip(), Types.VARCHAR).update();
        if (recorded == 0) throw conflict("You already rated this request.");
        jdbc.sql("""
                INSERT INTO ticket_events (ticket_id, type, actor_id, customer_visible)
                VALUES (:id, 'RATED', :requester, true)
                """).param("id", id).param("requester", requester).update();
        jdbc.sql("""
                UPDATE tickets SET last_public_activity_at = GREATEST(last_public_activity_at, now())
                WHERE id = :id AND requester_id = :requester
                """).param("id", id).param("requester", requester).update();
    }

    private State lock(long requester, long id) {
        return jdbc.sql("""
                SELECT customer_ticket_status(status) AS status, resolved_at
                FROM tickets WHERE id = :id AND requester_id = :requester FOR UPDATE
                """).param("id", id).param("requester", requester)
                .query(State.class).optional().orElseThrow(PortalRequests::missing);
    }

    private List<Action> actions(CustomerStatus status, OffsetDateTime resolvedAt, Rating rating) {
        if (open(status)) return List.of(Action.COMMENT, Action.CANCEL);
        var allowed = new ArrayList<Action>();
        if (status == CustomerStatus.RESOLVED) {
            allowed.add(Action.CONFIRM_RESOLVED);
            if (withinWindow(resolvedAt)) allowed.add(Action.COMMENT);
        }
        if (status == CustomerStatus.RESOLVED || status == CustomerStatus.CLOSED) {
            if (withinWindow(resolvedAt)) allowed.add(Action.REOPEN);
            if (rating == null) allowed.add(Action.RATE);
        }
        return allowed;
    }

    private boolean withinWindow(OffsetDateTime resolvedAt) {
        return resolvedAt != null && OffsetDateTime.now().isBefore(resolvedAt.plusDays(reopenDays));
    }

    private void requireReopen(State state) {
        if ((state.status() != CustomerStatus.RESOLVED && state.status() != CustomerStatus.CLOSED)
                || !withinWindow(state.resolvedAt())) {
            throw conflict("This request cannot be reopened. If you still need help, raise a new request.");
        }
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    private List<TrackerStep> tracker(OwnedRequest ticket, List<PublicEvent> events) {
        var current = ticket.status();
        if (current == CustomerStatus.CANCELLED) return List.of();
        var reached = new HashMap<Integer, OffsetDateTime>();
        reached.put(1, ticket.createdAt());
        for (var event : events) {
            if (event.status() != null) reached.putIfAbsent(event.status().step, event.at());
        }
        return STEPS.stream().map(step -> new TrackerStep(step, step.label,
                step.step < current.step || current == CustomerStatus.CLOSED ? "done" :
                        step.step == current.step ? "current" : "upcoming",
                step.step <= current.step ? reached.get(step.step) : null,
                step.step == current.step && current == CustomerStatus.WAITING_ON_YOU ? current.label : null)).toList();
    }

    private JdbcClient.StatementSpec filters(String sql, long requester, String query, String pattern, String number) {
        return jdbc.sql(sql).param("requester", requester).param("query", query).param("pattern", pattern).param("number", number);
    }

    private static String literal(String value) {
        return value.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }

    private static boolean open(CustomerStatus status) {
        return status != CustomerStatus.CANCELLED && status != CustomerStatus.CLOSED && status != CustomerStatus.RESOLVED;
    }

    private static void requireOpen(CustomerStatus status, String message) {
        if (!open(status)) throw new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "We could not find that request. It may belong to another account.");
    }

    private static String activityLabel(String type, String author, String code) {
        if ("COMMENT_ADDED".equals(type)) return "You".equals(author) ? "You sent a message" : author + " replied";
        if ("CREATED".equals(type)) return "Request received";
        if ("REOPENED".equals(type)) return "Request reopened";
        if ("RATED".equals(type)) return "Support rated";
        if (code != null) return CustomerStatus.valueOf(code).label;
        return "Request updated";
    }

    enum Tab {
        OPEN(PortalRequests.OPEN), WAITING(PortalRequests.WAITING), RESOLVED(PortalRequests.RESOLVED), ALL("true");
        final String filter;
        Tab(String filter) { this.filter = filter; }
    }

    private record OwnedRequest(long id, String title, String description, Impact impact, CustomerStatus status,
                                OffsetDateTime createdAt, OffsetDateTime updatedAt, OffsetDateTime resolvedAt, String handledBy) {}
    private record State(CustomerStatus status, OffsetDateTime resolvedAt) {}

    private record PublicEvent(String type, OffsetDateTime at, CustomerStatus status, String author, String role, String body, Long commentId) {
        Activity view(List<Attachments.LinkedFile> files) {
            if ("COMMENT_ADDED".equals(type)) return new Activity("COMMENT", at, null, new Author(author, role), body,
                    files.stream().filter(file -> commentId.equals(file.commentId())).map(Attachments.LinkedFile::info).toList());
            return new Activity("STATUS", at, activityLabel(type, author, status == null ? null : status.name()), null, null, null);
        }
    }
}
