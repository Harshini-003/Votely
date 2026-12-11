package com.votely.poll;

import jakarta.persistence.*;
import java.io.Serializable;
import java.time.Instant;

@Entity
@Table(name="voter_participation")
class Participation {
    @EmbeddedId Key id;
    @Column(length=36) String receiptId;
    @Column(length=36) String idempotencyKey;
    @Column(length=64) String requestDigest;
    Instant submittedAt;

    @Embeddable
    record Key(@Column(length=36) String pollId,@Column(length=36) String voterId) implements Serializable {}
}

@Entity
@Table(name="votes")
class Ballot {
    @Id @Column(length=36) String id;
    @Column(length=36) String pollId;
    @Column(length=36) String attributedVoterId;
}

@Entity
@Table(name="vote_selections")
class VoteSelection {
    @EmbeddedId Key id;
    @Column(length=36) String pollId;

    @Embeddable
    record Key(@Column(length=36) String ballotId,@Column(length=36) String optionId) implements Serializable {}
}
