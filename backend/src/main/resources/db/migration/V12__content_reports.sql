CREATE TABLE content_reports (
    id VARCHAR(36) PRIMARY KEY,
    resource_type VARCHAR(12) NOT NULL,
    resource_id VARCHAR(36) NOT NULL,
    reporter_id VARCHAR(36) NOT NULL,
    reason VARCHAR(500) NOT NULL,
    status VARCHAR(16) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    reviewer_id VARCHAR(36),
    reviewed_at TIMESTAMP(6),
    UNIQUE (resource_type,resource_id,reporter_id),
    FOREIGN KEY (reporter_id) REFERENCES users(id),
    FOREIGN KEY (reviewer_id) REFERENCES users(id)
);
CREATE INDEX ix_content_reports_status ON content_reports(status,created_at);
