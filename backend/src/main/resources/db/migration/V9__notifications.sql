CREATE TABLE notifications (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    event_key VARCHAR(110) NOT NULL,
    message VARCHAR(240) NOT NULL,
    destination VARCHAR(110) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    read_at TIMESTAMP(6),
    UNIQUE (user_id,event_key),
    FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX ix_notifications_user_recent ON notifications(user_id,created_at);
CREATE INDEX ix_notifications_user_unread ON notifications(user_id,read_at);

CREATE TABLE notification_preferences (
    user_id VARCHAR(36) PRIMARY KEY,
    reminders BOOLEAN NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
);
