CREATE TABLE help_article_seed (
    id BOOLEAN PRIMARY KEY CHECK (id)
);

CREATE TABLE help_deflections (
    requester_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    draft_id UUID NOT NULL,
    article_id BIGINT REFERENCES help_articles(id) ON DELETE SET NULL,
    PRIMARY KEY (requester_id, draft_id)
);

CREATE INDEX idx_tickets_linked_duplicates ON tickets(duplicate_of_id, id) WHERE status = 'DUPLICATE';
