CREATE TABLE saved_polls (
    user_id VARCHAR(36) NOT NULL,
    poll_id VARCHAR(36) NOT NULL,
    saved_at TIMESTAMP(6) NOT NULL,
    PRIMARY KEY (user_id,poll_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE
);
CREATE INDEX ix_saved_polls_recent ON saved_polls(user_id,saved_at);
