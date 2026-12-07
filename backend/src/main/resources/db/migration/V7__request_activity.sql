ALTER TABLE tickets ADD COLUMN submission_key UUID;
ALTER TABLE tickets ADD CONSTRAINT tickets_requester_submission_key UNIQUE (requester_id, submission_key);

CREATE FUNCTION customer_ticket_status(internal_status text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE internal_status
        WHEN 'ROUTED' THEN 'WITH_TEAM'
        WHEN 'IN_PROGRESS' THEN 'IN_PROGRESS'
        WHEN 'WAITING_ON_CUSTOMER' THEN 'WAITING_ON_YOU'
        WHEN 'RESOLVED' THEN 'RESOLVED'
        WHEN 'CLOSED' THEN 'CLOSED'
        WHEN 'CANCELLED' THEN 'CANCELLED'
        WHEN 'DUPLICATE' THEN 'LINKED'
        ELSE 'RECEIVED'
    END
$$;

CREATE FUNCTION log_ticket_created() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO ticket_events (ticket_id, type, actor_id, customer_visible, data, created_at)
    VALUES (NEW.id, 'CREATED', NEW.requester_id, true, jsonb_build_object('to', NEW.status), NEW.created_at);
    RETURN NEW;
END;
$$;

CREATE TRIGGER ticket_created AFTER INSERT ON tickets
FOR EACH ROW EXECUTE FUNCTION log_ticket_created();

-- Both the API and the triage worker update tickets. The audit event and public activity must commit with the change.
CREATE FUNCTION log_ticket_change() RETURNS trigger LANGUAGE plpgsql AS $$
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
        VALUES (NEW.id, CASE NEW.status WHEN 'RESOLVED' THEN 'RESOLVED' WHEN 'CANCELLED' THEN 'CANCELLED'
                                      WHEN 'CLOSED' THEN 'CLOSED' ELSE 'STATUS_CHANGED' END,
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

CREATE TRIGGER ticket_changed BEFORE UPDATE OF status, assignee_id, team_id, category_id ON tickets
FOR EACH ROW EXECUTE FUNCTION log_ticket_change();

CREATE INDEX idx_ticket_public_events ON ticket_events(ticket_id, created_at DESC, id DESC)
    WHERE customer_visible;
CREATE INDEX idx_ticket_customer_replied ON tickets(id) WHERE customer_reply_pending;
