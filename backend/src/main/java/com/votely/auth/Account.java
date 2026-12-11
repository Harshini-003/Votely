package com.votely.auth;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "users")
class Account {
    @Id @Column(length = 36) String id;
    @Column(nullable = false, length = 254) String email;
    @Column(name = "full_name", nullable = false, length = 120) String name;
    @Column(nullable = false, length = 60) String passwordHash;
    @Column(nullable = false, length = 16) String status;
    @Column(nullable = false) boolean emailVerified;
    @Column(nullable = false, length = 12) String theme;
    @Column(nullable = false) Instant termsAcceptedAt;
    @Column(nullable = false) Instant createdAt;
    @Column(nullable = false) Instant updatedAt;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "user_roles", joinColumns = @JoinColumn(name = "user_id"),
            inverseJoinColumns = @JoinColumn(name = "role_name"))
    Set<Role> roles = new HashSet<>();

    boolean canSignIn() {
        return emailVerified && "ACTIVE".equals(status);
    }
}
