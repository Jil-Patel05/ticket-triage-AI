CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE teams (
  id   SMALLSERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE            -- e.g. SRE and Infrastructure
);

CREATE TABLE users (
  id            BIGSERIAL PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  full_name     VARCHAR(120) NOT NULL,
  role          VARCHAR(20)  NOT NULL CHECK (role IN ('ADMIN','TEAM_LEAD','AGENT')),
  team_id       SMALLINT REFERENCES teams(id),          -- NULL for admin
  is_available  BOOLEAN NOT NULL DEFAULT TRUE,          -- "Away" toggle
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id              SMALLSERIAL PRIMARY KEY,
  code            VARCHAR(40) NOT NULL UNIQUE,          -- e.g. LOGIN_AUTH
  name            VARCHAR(80) NOT NULL,                 -- e.g. Login and authentication
  default_team_id SMALLINT NOT NULL REFERENCES teams(id)  -- the category -> team mapping
);

CREATE TABLE tickets (
  id               BIGSERIAL PRIMARY KEY,
  title            VARCHAR(200) NOT NULL,
  description      TEXT         NOT NULL,
  requester_name   VARCHAR(120),
  requester_email  VARCHAR(255),
  status           VARCHAR(20)  NOT NULL DEFAULT 'NEW'
    CHECK (status IN ('NEW','TRIAGING','NEEDS_REVIEW','ROUTED','IN_PROGRESS',
                      'RESOLVED','DUPLICATE','TRIAGE_FAILED')),
  -- Final values (auto-routed or human-confirmed). AI suggestions live in ai_predictions.
  category_id      SMALLINT REFERENCES categories(id),
  priority         VARCHAR(2) CHECK (priority IN ('P1','P2','P3','P4')),
  is_urgent        BOOLEAN NOT NULL DEFAULT FALSE,
  team_id          SMALLINT REFERENCES teams(id),       -- set by AI on auto-route, or by a human
  assignee_id      BIGINT REFERENCES users(id),         -- set only by the team (claim / assign)
  routing_source   VARCHAR(5) CHECK (routing_source IN ('AI','HUMAN')),
  -- Ground truth flag: category confirmed by a human or by seed data. kNN learns ONLY from these.
  is_labeled       BOOLEAN NOT NULL DEFAULT FALSE,
  resolution_notes TEXT,
  resolved_at      TIMESTAMPTZ,
  duplicate_of_id  BIGINT REFERENCES tickets(id),
  triage_error     TEXT,                                -- last failure reason (TRIAGE_FAILED)
  source           VARCHAR(10) NOT NULL DEFAULT 'USER' CHECK (source IN ('USER','SEED')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tickets_status       ON tickets(status);
CREATE INDEX idx_tickets_team_status  ON tickets(team_id, status);
CREATE INDEX idx_tickets_assignee     ON tickets(assignee_id);
CREATE INDEX idx_tickets_category     ON tickets(category_id);
CREATE INDEX idx_tickets_created_at   ON tickets(created_at DESC);
-- Full-text baseline for the "keyword vs semantic" comparison (S6)
CREATE INDEX idx_tickets_fts ON tickets
  USING gin (to_tsvector('english', title || ' ' || description));

CREATE TABLE ticket_embeddings (
  ticket_id  BIGINT PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
  embedding  vector(768) NOT NULL,            -- must match the embedding model's dimension
  model      VARCHAR(80) NOT NULL,            -- e.g. nomic-embed-text
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- HNSW = approximate nearest-neighbour index. Overkill for ~1k rows (an exact scan is instant)
-- but included on purpose so you can explain the exact-vs-approximate trade-off.
CREATE INDEX idx_ticket_embeddings_hnsw
  ON ticket_embeddings USING hnsw (embedding vector_cosine_ops);

CREATE TABLE ai_predictions (
  id                   BIGSERIAL PRIMARY KEY,
  ticket_id            BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  strategy             VARCHAR(10) NOT NULL CHECK (strategy IN ('KNN_ONLY','LLM_ONLY','HYBRID')),
  category_id          SMALLINT REFERENCES categories(id),   -- final merged suggestion
  category_confidence  NUMERIC(4,3),
  team_id              SMALLINT REFERENCES teams(id),        -- suggested team (from the mapping)
  knn_category_id      SMALLINT REFERENCES categories(id),   -- kept separately for transparency
  knn_confidence       NUMERIC(4,3),
  knn_neighbours       JSONB,   -- [{"ticketId":7,"title":"...","category":"BUG","similarity":0.91}, ...]
  llm_category_id      SMALLINT REFERENCES categories(id),
  priority             VARCHAR(2),
  is_urgent            BOOLEAN,
  urgency_reasons      JSONB,                                -- ["mentions production down", ...]
  sentiment            VARCHAR(10),
  summary              TEXT,
  suggested_reply      TEXT,                                 -- optional A11
  possible_incident    BOOLEAN NOT NULL DEFAULT FALSE,
  embedding_model      VARCHAR(80),
  llm_model            VARCHAR(80),
  latency_ms           INT,
  llm_fallback_used    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_predictions_ticket ON ai_predictions(ticket_id, created_at DESC);

CREATE TABLE ticket_similarities (
  ticket_id         BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  similar_ticket_id BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  score             NUMERIC(5,4) NOT NULL,
  kind              VARCHAR(10)  NOT NULL CHECK (kind IN ('DUPLICATE','SIMILAR')),
  dismissed         BOOLEAN NOT NULL DEFAULT FALSE,          -- agent said "not a duplicate"
  PRIMARY KEY (ticket_id, similar_ticket_id)
);

CREATE TABLE feedback (
  id            BIGSERIAL PRIMARY KEY,
  ticket_id     BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  prediction_id BIGINT REFERENCES ai_predictions(id),
  field         VARCHAR(20) NOT NULL
    CHECK (field IN ('CATEGORY','PRIORITY','URGENCY','TEAM','DUPLICATE')),
  ai_value      VARCHAR(80),
  human_value   VARCHAR(80),
  accepted      BOOLEAN NOT NULL,
  agent_id      BIGINT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE evaluation_runs (
  id         BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  config     JSONB NOT NULL,       -- thresholds, k, models, strategy list
  report     JSONB NOT NULL        -- all metrics (Section 14)
);
