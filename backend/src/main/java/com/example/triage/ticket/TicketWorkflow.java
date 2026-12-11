package com.example.triage.ticket;

import com.example.triage.auth.SignedInUser;
import com.example.triage.attachment.Attachments;
import com.example.triage.comment.ConversationStore;
import com.example.triage.comment.ConversationStore.Visibility;
import com.example.triage.messaging.TriageRequested;
import com.example.triage.notification.Notifications;
import com.example.triage.notification.Notifications.Kind;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("api")
@Transactional
class TicketWorkflow {
    private static final Set<String> CONFIRMABLE = Set.of("NEEDS_REVIEW", "ROUTED", "IN_PROGRESS", "TRIAGE_FAILED");
    private final JdbcClient jdbc;
    private final Predictions predictions;
    private final ApplicationEventPublisher events;
    private final ConversationStore conversation;
    private final Attachments attachments;
    private final Notifications notifications;

    TicketWorkflow(JdbcClient jdbc, Predictions predictions, ApplicationEventPublisher events, ConversationStore conversation,
                   Attachments attachments, Notifications notifications) {
        this.jdbc = jdbc;
        this.predictions = predictions;
        this.events = events;
        this.conversation = conversation;
        this.attachments = attachments;
        this.notifications = notifications;
    }

    void retry(long id, SignedInUser user) {
        var state = lock(id, user);
        requireTeam(user, state.teamId());
        requireState("TRIAGE_FAILED".equals(state.status()), "Only failed triage can be run again.");
        int run = jdbc.sql("""
                UPDATE tickets SET status='NEW',triage_run=triage_run+1,triage_claim=NULL,
                    triage_error=NULL,updated_at=now() WHERE id=:id RETURNING triage_run
                """).param("id", id).query(Integer.class).single();
        events.publishEvent(new TriageRequested(id, run));
    }

    void accept(long id, SignedInUser user, boolean assignToMe) {
        var state = lock(id, user);
        var prediction = predictions.latest(id).orElseThrow(() -> conflict("There are no suggestions to accept."));
        jdbc.sql("""
                INSERT INTO ticket_accept_undo (ticket_id, agent_id, accepted_at, expires_at, previous)
                SELECT :id, :agent, now(), now() + interval '10 seconds', to_jsonb(state)
                FROM (SELECT status, category_id, priority, is_urgent, team_id, assignee_id,
                             routing_source, is_labeled, triage_error FROM tickets WHERE id = :id) state
                ON CONFLICT (ticket_id) DO UPDATE SET agent_id = EXCLUDED.agent_id, accepted_at = EXCLUDED.accepted_at,
                    expires_at = EXCLUDED.expires_at, previous = EXCLUDED.previous
                """).param("id", id).param("agent", user.id()).update();
        confirm(id, user, state, prediction, prediction.categoryId(), prediction.priority(),
                prediction.isUrgent(), prediction.teamId(), assignToMe);
    }

    void undoAccept(long id, SignedInUser user) {
        lock(id, user);
        // An undo belongs to the original agent and only applies if no one has changed the ticket since accepting.
        var acceptedAt = jdbc.sql("""
                WITH saved AS (
                    DELETE FROM ticket_accept_undo u USING tickets t
                    WHERE u.ticket_id = :id AND u.agent_id = :agent AND u.expires_at >= statement_timestamp()
                      AND t.id = u.ticket_id AND t.updated_at = u.accepted_at
                    RETURNING u.accepted_at, u.previous
                )
                UPDATE tickets t SET status=p.status, category_id=p.category_id, priority=p.priority,
                    is_urgent=p.is_urgent, team_id=p.team_id, assignee_id=p.assignee_id,
                    routing_source=p.routing_source, is_labeled=p.is_labeled, triage_error=p.triage_error, updated_at=now()
                FROM saved CROSS JOIN LATERAL jsonb_populate_record(NULL::tickets, saved.previous) p
                WHERE t.id=:id RETURNING saved.accepted_at
                """).param("id", id).param("agent", user.id()).query(OffsetDateTime.class).optional()
                .orElseThrow(() -> conflict("This acceptance can no longer be undone."));
        jdbc.sql("""
                DELETE FROM feedback WHERE ticket_id = :id AND agent_id = :agent
                  AND created_at = :accepted AND field <> 'DUPLICATE'
                """).param("id", id).param("agent", user.id()).param("accepted", acceptedAt).update();
    }

    void override(long id, SignedInUser user, short categoryId, String priority, boolean urgent, Short teamId) {
        var state = lock(id, user);
        short mapped = jdbc.sql("SELECT default_team_id FROM categories WHERE id=:id").param("id", categoryId)
                .query(Short.class).optional().orElseThrow(() -> missing("Category could not be found."));
        confirm(id, user, state, predictions.latest(id).orElse(null), categoryId, priority, urgent,
                teamId == null ? mapped : teamId, false);
    }

    private void confirm(long id, SignedInUser user, State state, Predictions.Prediction ai, short categoryId,
                         String priority, boolean urgent, short teamId, boolean assignToMe) {
        requireState(CONFIRMABLE.contains(state.status()), "This ticket is not ready to confirm.");
        requireTeam(user, state.teamId());
        if (jdbc.sql("SELECT id FROM teams WHERE id=:id").param("id", teamId).query(Short.class).optional().isEmpty()) {
            throw missing("Team could not be found.");
        }
        if (assignToMe) {
            if (!Objects.equals(user.teamId(), teamId)) throw forbidden();
            requireState(state.assigneeId() == null || Objects.equals(state.assigneeId(), user.id()),
                    "This ticket already has an assignee.");
        }
        Long assignee = assignToMe ? Long.valueOf(user.id()) :
                Objects.equals(state.teamId(), teamId) ? state.assigneeId() : null;
        jdbc.sql("""
                UPDATE tickets SET status=:status,category_id=:category,priority=:priority,is_urgent=:urgent,
                  team_id=:team,assignee_id=:assignee,is_labeled=true,routing_source='HUMAN',
                  updated_at=now(),triage_error=NULL
                WHERE id=:id
                """).param("id", id).param("status", assignee == null ? "ROUTED" : "IN_PROGRESS")
                .param("category", categoryId).param("priority", priority).param("urgent", urgent)
                .param("team", teamId).param("assignee", assignee, Types.BIGINT).update();
        if (ai != null) {
            feedback(id, ai.id(), "CATEGORY", String.valueOf(ai.categoryId()), String.valueOf(categoryId), user.id());
            feedback(id, ai.id(), "PRIORITY", ai.priority(), priority, user.id());
            feedback(id, ai.id(), "URGENCY", String.valueOf(ai.isUrgent()), String.valueOf(urgent), user.id());
            feedback(id, ai.id(), "TEAM", String.valueOf(ai.teamId()), String.valueOf(teamId), user.id());
        }
    }

    void claim(long id, SignedInUser user) {
        var state = lock(id, user);
        requireState("ROUTED".equals(state.status()) && state.teamId() != null, "Confirm a team before claiming this ticket.");
        if (!Objects.equals(user.teamId(), state.teamId())) throw forbidden();
        setAssignee(id, user.id());
    }

    void assign(long id, SignedInUser user, long assigneeId) {
        var state = lock(id, user);
        requireState(Set.of("ROUTED", "IN_PROGRESS").contains(state.status()) && state.teamId() != null,
                "Confirm a team before assigning this ticket.");
        requireTeamLead(user, state.teamId());
        Short targetTeam = jdbc.sql("SELECT team_id FROM users WHERE id=:id AND team_id IS NOT NULL")
                .param("id", assigneeId).query(Short.class).optional().orElseThrow(() -> missing("Team member was not found."));
        if (!Objects.equals(state.teamId(), targetTeam)) throw conflict("Select a member of the assigned team.");
        setAssignee(id, assigneeId);
    }

    private void setAssignee(long id, Long assignee) {
        jdbc.sql("UPDATE tickets SET assignee_id=:assignee,status=:status,updated_at=now() WHERE id=:id")
                .param("id", id).param("assignee", assignee, Types.BIGINT)
                .param("status", assignee == null ? "ROUTED" : "IN_PROGRESS").update();
    }

    void release(long id, SignedInUser user) {
        var state = lock(id, user);
        requireState("IN_PROGRESS".equals(state.status()), "This ticket is not assigned.");
        requireAssigneeOrLead(user, state);
        setAssignee(id, null);
    }

    @Transactional(readOnly = true)
    List<ConversationStore.StaffEntry> timeline(long id) {
        if (jdbc.sql("SELECT id FROM tickets WHERE id = :id").param("id", id).query(Long.class).optional().isEmpty()) {
            throw missing("This ticket could not be found.");
        }
        return conversation.staffTimeline(id);
    }

    void addComment(long id, SignedInUser user, String body, Visibility visibility, boolean waitForCustomer, List<Long> files) {
        var state = lock(id, user);
        requireTeam(user, state.teamId());
        if (waitForCustomer) {
            requireState(visibility == Visibility.PUBLIC && "IN_PROGRESS".equals(state.status()),
                    "Wait for customer is available with a public reply while the ticket is in progress.");
        }
        if (visibility == Visibility.PUBLIC) {
            requireState(!Set.of("RESOLVED", "CLOSED", "CANCELLED").contains(state.status()),
                    "Public replies are closed for this ticket.");
        }
        long comment = conversation.add(id, user.id(), body, visibility);
        attachments.link(user.id(), id, comment, files);
        if (visibility == Visibility.PUBLIC) {
            jdbc.sql("""
                    UPDATE tickets SET customer_reply_pending = false,
                        status = CASE WHEN :wait THEN 'WAITING_ON_CUSTOMER' ELSE status END,
                        updated_at = CASE WHEN :wait THEN now() ELSE updated_at END
                    WHERE id = :id
                    """).param("id", id).param("wait", waitForCustomer).update();
            notifications.requester(id, waitForCustomer ? Kind.WAITING_ON_YOU : Kind.AGENT_REPLIED, user.fullName());
        }
    }

    void resolve(long id, SignedInUser user, String customerMessage, String notes, List<Long> files) {
        var state = lock(id, user);
        requireState(Set.of("ROUTED", "IN_PROGRESS", "WAITING_ON_CUSTOMER").contains(state.status()),
                "Confirm the ticket before resolving it.");
        if (state.assigneeId() == null) requireTeam(user, state.teamId());
        else requireAssigneeOrLead(user, state);
        long comment = conversation.add(id, user.id(), customerMessage, Visibility.PUBLIC);
        attachments.link(user.id(), id, comment, files);
        jdbc.sql("""
                UPDATE tickets SET status='RESOLVED',resolution_notes=:notes,resolved_at=now(),
                    updated_at=now(),is_labeled=true,customer_reply_pending=false WHERE id=:id
                """).param("id", id).param("notes", notes == null || notes.isBlank() ? null : notes.strip(), Types.VARCHAR)
                .update();
        notifications.requester(id, Kind.RESOLVED, user.fullName());
        resolveLinkedDuplicates(id, user, customerMessage);
    }

    private void resolveLinkedDuplicates(long id, SignedInUser user, String customerMessage) {
        var linked = jdbc.sql("""
                WITH RECURSIVE duplicates(id) AS (
                    SELECT id FROM tickets WHERE duplicate_of_id = :primary AND status = 'DUPLICATE'
                    UNION
                    SELECT t.id FROM tickets t JOIN duplicates d ON t.duplicate_of_id = d.id
                    WHERE t.status = 'DUPLICATE'
                )
                UPDATE tickets SET status = 'RESOLVED', resolved_at = now(), updated_at = now(),
                    customer_reply_pending = false
                WHERE id IN (SELECT id FROM duplicates) AND status = 'DUPLICATE' RETURNING id
                """).param("primary", id).query(Long.class).list();
        for (long duplicate : linked) {
            conversation.add(duplicate, user.id(), customerMessage, Visibility.PUBLIC);
            notifications.requester(duplicate, Kind.RESOLVED, user.fullName());
        }
    }

    void duplicate(long id, SignedInUser user, long otherId) {
        if (id == otherId) throw conflict("A ticket cannot duplicate itself.");
        jdbc.sql("SELECT id FROM tickets WHERE id IN (:id, :target) ORDER BY id FOR NO KEY UPDATE")
                .param("id", id).param("target", otherId).query(Long.class).list();
        var state = lock(id, user);
        requireOpen(state);
        requireTeam(user, state.teamId());
        String target = jdbc.sql("SELECT status FROM tickets WHERE id=:id").param("id", otherId).query(String.class)
                .optional().orElseThrow(() -> missing("The related ticket could not be found."));
        requireState(!Set.of("DUPLICATE", "CANCELLED").contains(target), "Choose the original ticket.");
        boolean resolved = Set.of("RESOLVED", "CLOSED").contains(target);
        boolean suggested = Boolean.TRUE.equals(jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM ticket_similarities
                WHERE ticket_id=:id AND similar_ticket_id=:other AND kind='DUPLICATE' AND NOT dismissed)
                """).param("id", id).param("other", otherId).query(Boolean.class).single());
        jdbc.sql("""
                UPDATE tickets SET status = :status, duplicate_of_id = :other, triage_claim = NULL,
                    resolved_at = CASE WHEN :resolved THEN now() ELSE NULL END,
                    customer_reply_pending = false, updated_at = now() WHERE id = :id
                """).param("id", id).param("other", otherId).param("resolved", resolved)
                .param("status", resolved ? "RESOLVED" : "DUPLICATE").update();
        if (resolved) {
            String message = "The issue linked to this request has already been resolved.";
            conversation.add(id, user.id(), message, Visibility.PUBLIC);
            notifications.requester(id, Kind.RESOLVED, user.fullName());
            resolveLinkedDuplicates(id, user, message);
        }
        String confirmed = String.valueOf(otherId);
        feedback(id, predictionId(id), "DUPLICATE", suggested ? confirmed : null, confirmed, user.id());
    }

    void dismiss(long id, SignedInUser user, long otherId) {
        var state = lock(id, user);
        requireOpen(state);
        requireTeam(user, state.teamId());
        int updated = jdbc.sql("""
                UPDATE ticket_similarities SET dismissed=true
                WHERE ticket_id=:id AND similar_ticket_id=:other AND kind='DUPLICATE' AND NOT dismissed
                """).param("id", id).param("other", otherId).update();
        if (updated == 0) throw missing("Duplicate suggestion could not be found.");
        feedback(id, predictionId(id), "DUPLICATE", String.valueOf(otherId), "NOT_DUPLICATE", user.id());
    }

    private Long predictionId(long id) {
        return predictions.latest(id).map(Predictions.Prediction::id).orElse(null);
    }

    private void feedback(long ticketId, Long prediction, String field, String ai, String human, long userId) {
        jdbc.sql("""
                INSERT INTO feedback (ticket_id,prediction_id,field,ai_value,human_value,accepted,agent_id)
                VALUES (:id,:prediction,:field,:ai,:human,:accepted,:user)
                """).param("id", ticketId).param("prediction", prediction, Types.BIGINT).param("field", field)
                .param("ai", ai, Types.VARCHAR).param("human", human).param("accepted", Objects.equals(ai, human))
                .param("user", userId).update();
    }

    private State lock(long id, SignedInUser user) {
        conversation.setActor(user.id());
        return jdbc.sql("SELECT status,team_id,assignee_id FROM tickets WHERE id=:id FOR UPDATE")
                .param("id", id).query(State.class).optional().orElseThrow(() -> missing("This ticket could not be found."));
    }

    private void requireOpen(State state) {
        requireState(!Set.of("RESOLVED", "CLOSED", "CANCELLED", "DUPLICATE").contains(state.status()), "This ticket is closed.");
    }

    private void requireTeam(SignedInUser user, Short team) {
        if (team != null && user.role() != SignedInUser.Role.ADMIN && !Objects.equals(user.teamId(), team)) throw forbidden();
    }

    private void requireTeamLead(SignedInUser user, Short team) {
        requireTeam(user, team);
        if (user.role() == SignedInUser.Role.AGENT) throw forbidden();
    }

    private void requireAssigneeOrLead(SignedInUser user, State state) {
        if (!Objects.equals(user.id(), state.assigneeId())) requireTeamLead(user, state.teamId());
    }

    private void requireState(boolean allowed, String message) {
        if (!allowed) throw conflict(message);
    }

    private ResponseStatusException forbidden() {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, "Your role or team cannot perform this action.");
    }

    private ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    private ResponseStatusException missing(String message) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, message);
    }

    private record State(String status, Short teamId, Long assigneeId) {}
}
