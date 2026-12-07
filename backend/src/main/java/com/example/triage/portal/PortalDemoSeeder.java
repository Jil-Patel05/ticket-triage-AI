package com.example.triage.portal;

import com.example.triage.comment.ConversationStore;
import com.example.triage.comment.ConversationStore.Visibility;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("api")
@Order(1)
class PortalDemoSeeder implements ApplicationRunner {
    private static final List<Sample> SAMPLES = List.of(
            new Sample("ravi", "Can't sign in after changing my password", "The sign-in screen says my session expired after I reset my password.",
                    "identity", "WAITING_ON_CUSTOMER", "BLOCKING", "Which browser are you using?"),
            new Sample("ravi", "Charged twice this month", "Two charges with the same amount appeared on my statement.",
                    "billing", "RESOLVED", "MINOR", "We identified the second line as a pending authorization. Only one payment settled."),
            new Sample("ravi", "How do I rotate my API key?", "I need to replace the key used by our reporting job.",
                    "engineering", "ROUTED", "QUESTION", null),
            new Sample("ravi", "Dashboard takes a long time to open", "Since yesterday my workspace dashboard takes about 30 seconds to load.",
                    "sre", "IN_PROGRESS", "MINOR", "We are reviewing recent dashboard response times."),
            new Sample("anu", "Access to the new workspace", "I can sign in but the workspace switcher does not list the new workspace.",
                    "identity", "NEEDS_REVIEW", "MINOR", null),
            new Sample("anu", "Download the November invoice", "The invoice list does not show the PDF for November.",
                    "billing", "CLOSED", "QUESTION", "The November PDF is now available in Billing."),
            new Sample("anu", "One webhook delivery keeps timing out", "The test event succeeds, and the production event never reaches our endpoint.",
                    "engineering", "IN_PROGRESS", "MINOR", "Could you share the delivery ID? Leave out the signing secret."),
            new Sample("sam", "Several teammates cannot open reports", "The reports screen shows an error for three teammates.",
                    "sre", "ROUTED", "WIDESPREAD", null),
            new Sample("sam", "Unexpected sign-in prompt", "I see another sign-in prompt when I open AcmeCloud in a new tab.",
                    "identity", "NEEDS_REVIEW", "MINOR", null),
            new Sample("sam", "Invite a new billing administrator", "The billing administrator role is missing when I send an invitation.",
                    "billing", "WAITING_ON_CUSTOMER", "MINOR", "What role do you currently have in the workspace?"));

    private final JdbcClient jdbc;
    private final ConversationStore conversation;
    private final boolean enabled;

    PortalDemoSeeder(JdbcClient jdbc, ConversationStore conversation, @Value("${DEMO_SIGN_IN:true}") boolean enabled) {
        this.jdbc = jdbc;
        this.conversation = conversation;
        this.enabled = enabled;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!enabled) return;
        for (int index = 0; index < SAMPLES.size(); index++) {
            seed(SAMPLES.get(index), index);
        }
    }

    private void seed(Sample sample, int index) {
        var key = UUID.nameUUIDFromBytes(("portal-demo-v1:" + index).getBytes(StandardCharsets.UTF_8));
        var created = jdbc.sql("""
                INSERT INTO tickets (title, description, status, requester_id, requester_name, requester_email,
                    impact, submission_key, created_at, updated_at, last_public_activity_at)
                SELECT :title, :description, 'NEEDS_REVIEW', id, full_name, email, :impact, :key,
                    now() - interval '1 day' * :age, now() - interval '1 day' * :age, now() - interval '1 day' * :age
                FROM users WHERE role = 'REQUESTER' AND email = :email
                ON CONFLICT ON CONSTRAINT tickets_requester_submission_key DO NOTHING
                RETURNING id
                """).param("title", sample.title()).param("description", sample.description())
                .param("impact", sample.impact()).param("key", key).param("age", index + 1)
                .param("email", sample.requester() + "@customer.test").query(Long.class).optional();
        if (created.isEmpty() || "NEEDS_REVIEW".equals(sample.status())) return;

        long id = created.get();
        var agent = jdbc.sql("SELECT id, team_id FROM users WHERE role = 'AGENT' AND email = :email")
                .param("email", "agent." + sample.team() + "@acmecloud.test").query(Agent.class).single();
        conversation.setActor(agent.id());
        jdbc.sql("UPDATE tickets SET status = 'ROUTED', team_id = :team, updated_at = now() WHERE id = :id")
                .param("team", agent.teamId()).param("id", id).update();
        if ("ROUTED".equals(sample.status())) return;

        jdbc.sql("UPDATE tickets SET status = 'IN_PROGRESS', assignee_id = :agent, updated_at = now() WHERE id = :id")
                .param("agent", agent.id()).param("id", id).update();
        if (sample.reply() != null) conversation.add(id, agent.id(), sample.reply(), Visibility.PUBLIC);
        if ("CLOSED".equals(sample.status())) setStatus(id, "RESOLVED");
        setStatus(id, sample.status());
    }

    private void setStatus(long id, String status) {
        jdbc.sql("""
                UPDATE tickets SET status = :status, updated_at = now(),
                    resolved_at = CASE WHEN :status = 'RESOLVED' THEN now() ELSE resolved_at END,
                    closed_at = CASE WHEN :status = 'CLOSED' THEN now() ELSE closed_at END
                WHERE id = :id
                """).param("id", id).param("status", status).update();
    }

    private record Sample(String requester, String title, String description, String team, String status, String impact, String reply) {}
    private record Agent(long id, short teamId) {}
}
