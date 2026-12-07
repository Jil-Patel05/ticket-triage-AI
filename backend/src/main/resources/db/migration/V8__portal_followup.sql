CREATE OR REPLACE FUNCTION log_ticket_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    actor bigint := nullif(current_setting('triage.actor_id', true), '')::bigint;
    changed_at timestamptz := clock_timestamp();
    public_change boolean;
BEGIN
    IF OLD.status IS DISTINCT FROM NEW.status THEN
        public_change := customer_ticket_status(OLD.status) <> customer_ticket_status(NEW.status);
        IF public_change THEN
            NEW.last_public_activity_at := GREATEST(NEW.last_public_activity_at, changed_at);
        END IF;
        INSERT INTO ticket_events (ticket_id, type, actor_id, customer_visible, data, created_at)
        VALUES (NEW.id, CASE WHEN OLD.status IN ('RESOLVED', 'CLOSED') AND NEW.status IN ('ROUTED', 'IN_PROGRESS')
                        THEN 'REOPENED' WHEN NEW.status IN ('RESOLVED', 'CANCELLED', 'CLOSED') THEN NEW.status
                        ELSE 'STATUS_CHANGED' END,
                actor, public_change, jsonb_build_object('from', OLD.status, 'to', NEW.status), changed_at);
        IF OLD.status = 'TRIAGING' AND NEW.status IN ('ROUTED', 'NEEDS_REVIEW', 'TRIAGE_FAILED') THEN
            INSERT INTO ticket_events (ticket_id, type, actor_id, created_at)
            VALUES (NEW.id, 'TRIAGED', actor, changed_at);
        END IF;
    END IF;
    IF OLD.assignee_id IS DISTINCT FROM NEW.assignee_id THEN
        INSERT INTO ticket_events (ticket_id, type, actor_id, created_at)
        VALUES (NEW.id, 'ASSIGNED', actor, changed_at);
    END IF;
    IF OLD.team_id IS DISTINCT FROM NEW.team_id THEN
        INSERT INTO ticket_events (ticket_id, type, actor_id, created_at)
        VALUES (NEW.id, 'TEAM_CHANGED', actor, changed_at);
    END IF;
    IF OLD.category_id IS DISTINCT FROM NEW.category_id THEN
        INSERT INTO ticket_events (ticket_id, type, actor_id, created_at)
        VALUES (NEW.id, 'CATEGORY_CHANGED', actor, changed_at);
    END IF;
    RETURN NEW;
END;
$$;

CREATE UNIQUE INDEX idx_attachments_storage_name ON attachments(storage_name);
CREATE INDEX idx_attachments_ticket ON attachments(ticket_id, id);
CREATE INDEX idx_attachments_staged_age ON attachments(created_at) WHERE ticket_id IS NULL;
CREATE INDEX idx_tickets_auto_close ON tickets(resolved_at, id)
    WHERE status = 'RESOLVED' AND requester_id IS NOT NULL;
CREATE INDEX idx_notifications_recent ON notifications(user_id, created_at DESC, id DESC);
