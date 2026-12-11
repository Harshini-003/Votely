ALTER TABLE poll_settings ADD COLUMN anonymous BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE poll_settings ADD COLUMN min_selections INT NOT NULL DEFAULT 1;
ALTER TABLE poll_settings ADD COLUMN results_published BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE poll_options ADD CONSTRAINT uq_poll_options_id_poll UNIQUE (id,poll_id);

CREATE TABLE voter_participation (
    poll_id VARCHAR(36) NOT NULL,
    voter_id VARCHAR(36) NOT NULL,
    receipt_id VARCHAR(36) NOT NULL UNIQUE,
    idempotency_key VARCHAR(36) NOT NULL,
    request_digest VARCHAR(64) NOT NULL,
    submitted_at TIMESTAMP(6) NOT NULL,
    PRIMARY KEY(poll_id,voter_id),
    FOREIGN KEY(poll_id) REFERENCES polls(id),
    FOREIGN KEY(voter_id) REFERENCES users(id)
);
CREATE INDEX ix_participation_voter ON voter_participation(voter_id,submitted_at);

CREATE TABLE votes (
    id VARCHAR(36) NOT NULL,
    poll_id VARCHAR(36) NOT NULL,
    attributed_voter_id VARCHAR(36),
    PRIMARY KEY(id),
    UNIQUE(id,poll_id),
    FOREIGN KEY(poll_id) REFERENCES polls(id),
    FOREIGN KEY(attributed_voter_id) REFERENCES users(id)
);
CREATE INDEX ix_votes_poll ON votes(poll_id);

CREATE TABLE vote_selections (
    ballot_id VARCHAR(36) NOT NULL,
    poll_id VARCHAR(36) NOT NULL,
    option_id VARCHAR(36) NOT NULL,
    PRIMARY KEY(ballot_id,option_id),
    FOREIGN KEY(ballot_id,poll_id) REFERENCES votes(id,poll_id),
    FOREIGN KEY(option_id,poll_id) REFERENCES poll_options(id,poll_id)
);
CREATE INDEX ix_vote_selections_poll ON vote_selections(poll_id,option_id);
