package com.votely.poll;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "polls")
class Poll {
    enum Type { SINGLE, MULTIPLE, IMAGE, STAR, YES_NO }
    enum Status { DRAFT, SCHEDULED, ACTIVE, CLOSED, ARCHIVED }
    enum Visibility { PUBLIC, PRIVATE }

    @Id @Column(length = 36) String id;
    @Column(nullable = false, length = 36) String ownerId;
    @Column(nullable = false, length = 30) String categoryId;
    @Column(nullable = false, length = 200) String question;
    @Column(nullable = false, length = 2000) String description;
    @Enumerated(EnumType.STRING) @Column(name = "poll_type", length = 20) Type type;
    @Enumerated(EnumType.STRING) @Column(length = 12) Status status;
    @Enumerated(EnumType.STRING) @Column(length = 10) Visibility visibility;
    Instant opensAt;
    Instant closesAt;
    Instant createdAt;
    Instant updatedAt;
    @Version long revision;

    Status effectiveStatus(Instant now) {
        if (status != Status.ACTIVE && status != Status.SCHEDULED) return status;
        if (closesAt != null && !now.isBefore(closesAt)) return Status.CLOSED;
        return opensAt != null && now.isBefore(opensAt) ? Status.SCHEDULED : Status.ACTIVE;
    }
}
