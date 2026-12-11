CREATE TABLE admin_account_audit (
    id VARCHAR(36) PRIMARY KEY,
    actor_id VARCHAR(36) NOT NULL,
    target_id VARCHAR(36) NOT NULL,
    action VARCHAR(32) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    FOREIGN KEY (actor_id) REFERENCES users(id),
    FOREIGN KEY (target_id) REFERENCES users(id)
);
CREATE INDEX ix_admin_audit_time ON admin_account_audit(created_at);
