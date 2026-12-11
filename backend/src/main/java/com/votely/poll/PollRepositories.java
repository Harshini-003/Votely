package com.votely.poll;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

interface Polls extends JpaRepository<Poll, String>, JpaSpecificationExecutor<Poll> {
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select p from Poll p where p.id = :id")
    Optional<Poll> lockForVote(@Param("id") String id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Poll p where p.id = :id")
    Optional<Poll> lock(@Param("id") String id);

    @Modifying
    @Query("update Poll p set p.status = :next, p.revision = p.revision + 1, p.updatedAt = :now where p.status = :previous and p.closesAt <= :now")
    int closeDue(Poll.Status previous, Poll.Status next, Instant now);

    @Modifying
    @Query("update Poll p set p.status = :next, p.revision = p.revision + 1, p.updatedAt = :now where p.status = :previous and p.opensAt <= :now and (p.closesAt is null or p.closesAt > :now)")
    int openDue(Poll.Status previous, Poll.Status next, Instant now);
}

interface Categories extends JpaRepository<Category, String> {}
interface Options extends JpaRepository<PollOption, String> {
    List<PollOption> findByPollIdOrderByPositionIndex(String pollId);
    @Modifying @Query("delete from PollOption o where o.pollId = :pollId")
    void clear(String pollId);
}
interface Settings extends JpaRepository<PollSettings, String> {}
interface Eligibility extends JpaRepository<EligibleVoter, EligibleVoter.Key> {
    @Query("select e.id.userId from EligibleVoter e where e.id.pollId = :pollId")
    List<String> users(String pollId);
    @Modifying @Query("delete from EligibleVoter e where e.id.pollId = :pollId")
    void clear(String pollId);
}
interface Images extends JpaRepository<PollImage, String> {
    List<PollImage> findByPollId(String pollId);
    long countByPollId(String pollId);
}
