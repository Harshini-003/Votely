package com.votely.auth;

import jakarta.persistence.*;
import java.time.Instant;

@MappedSuperclass
abstract class Challenge {
    @Id @Column(length = 64) String tokenHash;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "user_id") Account account;
    @Column(nullable = false) Instant createdAt;
    @Column(nullable = false) Instant expiresAt;
    Instant consumedAt;
}

@Entity
@Table(name = "email_verification_tokens")
class VerificationToken extends Challenge {}

@Entity
@Table(name = "password_reset_tokens")
class ResetToken extends Challenge {}
