package com.votely.poll;

import jakarta.persistence.*;
import java.io.Serializable;
import java.time.Instant;

@Entity
@Table(name = "categories")
class Category {
    @Id @Column(length = 30) String id;
    @Column(length = 60) String name;
}

@Entity
@Table(name = "poll_options")
class PollOption {
    @Id @Column(length = 36) String id;
    @Column(length = 36) String pollId;
    int positionIndex;
    @Column(length = 150) String label;
    @Column(length = 36) String imageKey;
}

@Entity
@Table(name = "poll_settings")
class PollSettings {
    enum Results { AFTER_VOTING, AFTER_CLOSE, MANUAL, CREATOR_ONLY }
    @Id @Column(length = 36) String pollId;
    @Enumerated(EnumType.STRING) @Column(length = 24) Results resultVisibility;
    int maxSelections;
    int minSelections;
    boolean anonymous;
    boolean resultsPublished;
}

@Entity
@Table(name = "poll_eligible_voters")
class EligibleVoter {
    @EmbeddedId Key id;

    @Embeddable
    record Key(@Column(length = 36) String pollId, @Column(length = 36) String userId) implements Serializable {}
}

@Entity
@Table(name = "poll_images")
class PollImage {
    @Id @Column(length = 36) String id;
    @Column(length = 36) String pollId;
    Instant createdAt;
}
