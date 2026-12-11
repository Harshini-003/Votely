package com.votely.auth;

import jakarta.persistence.*;

@Entity
@Table(name = "roles")
class Role {
    @Id @Column(length = 16) String name;
}
