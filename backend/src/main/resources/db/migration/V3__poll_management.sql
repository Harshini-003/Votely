CREATE TABLE categories (
    id VARCHAR(30) PRIMARY KEY,
    name VARCHAR(60) NOT NULL UNIQUE
);
INSERT INTO categories (id, name) VALUES ('technology','Technology'),('education','Education'),
 ('business','Business'),('lifestyle','Lifestyle'),('entertainment','Entertainment'),('sports','Sports'),
 ('community','Community'),('general','General');

CREATE TABLE polls (
    id VARCHAR(36) PRIMARY KEY,
    owner_id VARCHAR(36) NOT NULL REFERENCES users(id),
    category_id VARCHAR(30) NOT NULL REFERENCES categories(id),
    question VARCHAR(200) NOT NULL,
    description VARCHAR(2000) NOT NULL,
    poll_type VARCHAR(20) NOT NULL,
    status VARCHAR(12) NOT NULL,
    visibility VARCHAR(10) NOT NULL,
    opens_at TIMESTAMP(6),
    closes_at TIMESTAMP(6),
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    revision BIGINT NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES users(id),
    FOREIGN KEY (category_id) REFERENCES categories(id)
);
CREATE INDEX ix_polls_owner ON polls(owner_id, updated_at);
CREATE INDEX ix_polls_discovery ON polls(visibility, status, category_id, created_at);
CREATE INDEX ix_polls_open ON polls(status, opens_at);
CREATE INDEX ix_polls_close ON polls(status, closes_at);

CREATE TABLE poll_options (
    id VARCHAR(36) PRIMARY KEY,
    poll_id VARCHAR(36) NOT NULL,
    position_index INT NOT NULL,
    label VARCHAR(150) NOT NULL,
    image_key VARCHAR(36),
    UNIQUE(poll_id, position_index),
    FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE
);

CREATE TABLE poll_settings (
    poll_id VARCHAR(36) PRIMARY KEY,
    result_visibility VARCHAR(24) NOT NULL,
    max_selections INT NOT NULL,
    FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE
);

CREATE TABLE poll_eligible_voters (
    poll_id VARCHAR(36) NOT NULL,
    user_id VARCHAR(36) NOT NULL,
    PRIMARY KEY (poll_id,user_id),
    FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE poll_images (
    id VARCHAR(36) PRIMARY KEY,
    poll_id VARCHAR(36) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE
);
CREATE INDEX ix_poll_images_poll ON poll_images(poll_id);
