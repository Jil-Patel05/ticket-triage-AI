-- 1) Requesters are real users
ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('ADMIN','TEAM_LEAD','AGENT','REQUESTER'));   -- team_id stays NULL for ADMIN and REQUESTER
ALTER TABLE users ADD COLUMN failed_logins INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN locked_until TIMESTAMPTZ;

-- 2) Tickets know their requester and the customer-facing facts
ALTER TABLE tickets ADD COLUMN requester_id BIGINT REFERENCES users(id);   -- NULL for seed tickets
ALTER TABLE tickets ADD COLUMN impact VARCHAR(10)
  CHECK (impact IN ('QUESTION','MINOR','BLOCKING','WIDESPREAD'));
ALTER TABLE tickets ADD COLUMN closed_at TIMESTAMPTZ;
ALTER TABLE tickets ADD COLUMN reopen_count INT NOT NULL DEFAULT 0;
ALTER TABLE tickets ADD COLUMN last_public_activity_at TIMESTAMPTZ;
UPDATE tickets SET last_public_activity_at = updated_at;
ALTER TABLE tickets ALTER COLUMN last_public_activity_at SET DEFAULT now();
ALTER TABLE tickets ALTER COLUMN last_public_activity_at SET NOT NULL;
ALTER TABLE tickets ADD COLUMN customer_reply_pending BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX idx_tickets_requester ON tickets(requester_id, last_public_activity_at DESC);

ALTER TABLE tickets DROP CONSTRAINT tickets_status_check;
ALTER TABLE tickets ADD CONSTRAINT tickets_status_check CHECK (status IN (
  'NEW','TRIAGING','NEEDS_REVIEW','ROUTED','IN_PROGRESS','WAITING_ON_CUSTOMER',
  'RESOLVED','CLOSED','CANCELLED','DUPLICATE','TRIAGE_FAILED'));

-- 3) Conversation
CREATE TABLE ticket_comments (
  id          BIGSERIAL PRIMARY KEY,
  ticket_id   BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author_id   BIGINT NOT NULL REFERENCES users(id),
  body        TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 5000),
  visibility  VARCHAR(8) NOT NULL DEFAULT 'PUBLIC' CHECK (visibility IN ('PUBLIC','INTERNAL')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_comments_ticket ON ticket_comments(ticket_id, created_at);

-- Activity log for both sides. customer_visible decides what a requester may see.
CREATE TABLE ticket_events (
  id               BIGSERIAL PRIMARY KEY,
  ticket_id        BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  type             VARCHAR(30) NOT NULL,   -- CREATED, STATUS_CHANGED, COMMENT_ADDED, ASSIGNED, TEAM_CHANGED,
                                           -- TRIAGED, CATEGORY_CHANGED, RESOLVED, REOPENED, CANCELLED, CLOSED, RATED
  actor_id         BIGINT REFERENCES users(id),     -- NULL = system or AI
  customer_visible BOOLEAN NOT NULL DEFAULT FALSE,
  data             JSONB NOT NULL DEFAULT '{}',     -- e.g. {"from":"IN_PROGRESS","to":"WAITING_ON_CUSTOMER"}
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_events_ticket ON ticket_events(ticket_id, created_at);

-- 4) Attachments (files live on disk, metadata here)
CREATE TABLE attachments (
  id           BIGSERIAL PRIMARY KEY,
  ticket_id    BIGINT REFERENCES tickets(id) ON DELETE CASCADE,    -- set when the message is sent
  comment_id   BIGINT REFERENCES ticket_comments(id) ON DELETE CASCADE,
  uploader_id  BIGINT NOT NULL REFERENCES users(id),
  file_name    VARCHAR(200) NOT NULL,     -- sanitized original name, display only
  storage_name VARCHAR(80)  NOT NULL,     -- random uuid on disk, never user-controlled
  content_type VARCHAR(100) NOT NULL,
  size_bytes   BIGINT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);   -- uploads not linked to a ticket within 1 hour are deleted by a scheduled job

-- 5) Notifications and ratings
CREATE TABLE notifications (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticket_id  BIGINT REFERENCES tickets(id) ON DELETE CASCADE,
  type       VARCHAR(30) NOT NULL,   -- AGENT_REPLIED, WAITING_ON_YOU, RESOLVED, CUSTOMER_REPLIED, REOPENED, CANCELLED
  message    VARCHAR(200) NOT NULL,  -- never contains internal information
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user ON notifications(user_id, read_at, created_at DESC);

CREATE TABLE csat_ratings (
  ticket_id  BIGINT PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
  rating     SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6) Help center
CREATE TABLE help_articles (
  id          BIGSERIAL PRIMARY KEY,
  slug        VARCHAR(120) NOT NULL UNIQUE,
  title       VARCHAR(200) NOT NULL,
  summary     VARCHAR(300) NOT NULL,
  body_md     TEXT NOT NULL,
  topic       VARCHAR(20) NOT NULL
    CHECK (topic IN ('GETTING_STARTED','LOGIN_ACCESS','BILLING','INTEGRATIONS','TROUBLESHOOTING')),
  published   BOOLEAN NOT NULL DEFAULT TRUE,
  helpful_yes INT NOT NULL DEFAULT 0,
  helpful_no  INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_articles_fts ON help_articles
  USING gin (to_tsvector('english', title || ' ' || summary || ' ' || body_md));

CREATE TABLE help_article_embeddings (
  article_id BIGINT PRIMARY KEY REFERENCES help_articles(id) ON DELETE CASCADE,
  embedding  vector(768) NOT NULL,          -- same model and dimension as ticket_embeddings
  model      VARCHAR(80) NOT NULL
);
CREATE INDEX idx_article_embeddings_hnsw
  ON help_article_embeddings USING hnsw (embedding vector_cosine_ops);

-- 7) Service notices
CREATE TABLE announcements (
  id         BIGSERIAL PRIMARY KEY,
  message    VARCHAR(300) NOT NULL,
  severity   VARCHAR(10) NOT NULL CHECK (severity IN ('INFO','WARNING','INCIDENT')),
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at   TIMESTAMPTZ
);
