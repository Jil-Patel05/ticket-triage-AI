ALTER TABLE tickets
    ADD COLUMN triage_run integer NOT NULL DEFAULT 0,
    ADD COLUMN triage_claim uuid;
