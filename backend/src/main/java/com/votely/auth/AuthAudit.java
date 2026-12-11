package com.votely.auth;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "authentication_audit_logs")
class AuthAudit {
    @Id @Column(length = 36) String id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "user_id") Account account;
    @Column(nullable = false, length = 32) String action;
    @Column(nullable = false) Instant createdAt;
}
