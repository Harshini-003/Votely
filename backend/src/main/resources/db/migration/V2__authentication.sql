CREATE TABLE users (
    id VARCHAR(36) PRIMARY KEY,
    email VARCHAR(254) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    password_hash VARCHAR(60) NOT NULL,
    status VARCHAR(16) NOT NULL,
    email_verified BOOLEAN NOT NULL,
    theme VARCHAR(12) NOT NULL,
    terms_accepted_at TIMESTAMP(6) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT ck_users_status CHECK (status IN ('ACTIVE', 'DISABLED')),
    CONSTRAINT ck_users_theme CHECK (theme IN ('SYSTEM', 'LIGHT', 'DARK'))
);

CREATE TABLE roles (name VARCHAR(16) PRIMARY KEY);
INSERT INTO roles(name) VALUES ('VOTER'), ('CREATOR'), ('ADMIN');

CREATE TABLE user_roles (
    user_id VARCHAR(36) NOT NULL,
    role_name VARCHAR(16) NOT NULL,
    PRIMARY KEY (user_id, role_name),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (role_name) REFERENCES roles(name)
);

CREATE TABLE refresh_tokens (
    token_hash VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    family_id VARCHAR(36) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    expires_at TIMESTAMP(6) NOT NULL,
    revoked_at TIMESTAMP(6),
    revocation_reason VARCHAR(16),
    FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX ix_refresh_user ON refresh_tokens(user_id, expires_at);
CREATE INDEX ix_refresh_family ON refresh_tokens(family_id, expires_at);

CREATE TABLE email_verification_tokens (
    token_hash VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    expires_at TIMESTAMP(6) NOT NULL,
    consumed_at TIMESTAMP(6),
    FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX ix_verify_user ON email_verification_tokens(user_id, expires_at);

CREATE TABLE password_reset_tokens (
    token_hash VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    expires_at TIMESTAMP(6) NOT NULL,
    consumed_at TIMESTAMP(6),
    FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX ix_reset_user ON password_reset_tokens(user_id, expires_at);

CREATE TABLE authentication_audit_logs (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36),
    action VARCHAR(32) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX ix_auth_audit_time ON authentication_audit_logs(created_at);
CREATE INDEX ix_auth_audit_user ON authentication_audit_logs(user_id, created_at);
