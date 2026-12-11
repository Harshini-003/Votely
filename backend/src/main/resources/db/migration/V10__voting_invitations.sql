CREATE TABLE voting_invitations (
    id VARCHAR(36) PRIMARY KEY,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    resource_type VARCHAR(12) NOT NULL,
    resource_id VARCHAR(36) NOT NULL,
    owner_id VARCHAR(36) NOT NULL,
    recipient_id VARCHAR(36) NOT NULL,
    expires_at TIMESTAMP(6) NOT NULL,
    redeemed_at TIMESTAMP(6),
    revoked_at TIMESTAMP(6),
    FOREIGN KEY (owner_id) REFERENCES users(id),
    FOREIGN KEY (recipient_id) REFERENCES users(id)
);
CREATE INDEX ix_invites_owner ON voting_invitations(owner_id,resource_type,resource_id);
