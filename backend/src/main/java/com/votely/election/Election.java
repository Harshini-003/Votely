package com.votely.election;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="elections")
class Election {
    enum State { DRAFT,NOMINATIONS_OPEN,NOMINATIONS_CLOSED,SCHEDULED,VOTING_OPEN,VOTING_CLOSED,RESULTS_PUBLISHED,ARCHIVED,CANCELLED }
    @Id @Column(length=36) String id;
    @Column(length=36) String ownerId;
    @Column(length=200) String title;
    @Column(length=160) String organization;
    @Column(length=24) String category;
    @Column(length=3000) String description;
    @Column(length=3000) String rules;
    @Enumerated(EnumType.STRING) @Column(length=24) State status;
    boolean privateElection;
    boolean allowMultipleNominations;
    Instant nominationOpen;
    Instant nominationClose;
    Instant votingOpen;
    Instant votingClose;
    Instant createdAt;
    Instant updatedAt;
    @Version long revision;

    State effective(Instant now) {
        return switch(status) {
            case NOMINATIONS_OPEN,NOMINATIONS_CLOSED -> now.isBefore(nominationOpen) ? State.SCHEDULED
                    : now.isBefore(nominationClose) ? State.NOMINATIONS_OPEN : State.NOMINATIONS_CLOSED;
            case SCHEDULED,VOTING_OPEN -> !now.isBefore(votingClose) ? State.VOTING_CLOSED
                    : now.isBefore(votingOpen) ? State.SCHEDULED : State.VOTING_OPEN;
            default -> status;
        };
    }
}
