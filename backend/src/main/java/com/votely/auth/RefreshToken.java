package com.votely.auth;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "refresh_tokens")
class RefreshToken {
    @Id @Column(length = 64) String tokenHash;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "user_id") Account account;
    @Column(nullable = false, length = 36) String familyId;
    @Column(nullable = false) Instant createdAt;
    @Column(nullable = false) Instant expiresAt;
    Instant revokedAt;
    @Column(length = 16) String revocationReason;

    boolean active(Instant now) {
        return revokedAt == null && expiresAt.isAfter(now);
    }
}
