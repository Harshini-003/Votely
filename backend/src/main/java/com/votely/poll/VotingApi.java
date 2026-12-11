package com.votely.poll;

import com.votely.live.ResultAccess;
import com.votely.live.ResultsChanged;
import org.springframework.context.ApplicationEventPublisher;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
@Profile("!preview")
class VotingApi implements ResultAccess {
    static final String UUID_PATTERN = "[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}";
    record Submission(@NotEmpty @Size(max=12) List<@NotBlank @Pattern(regexp=UUID_PATTERN) String> optionIds) {}
    record Receipt(String id,String pollId,String question,Instant submittedAt) {}
    record Status(String state,Receipt receipt,boolean canViewResults,boolean anonymous,int minSelections,int maxSelections) {}
    record Count(String optionId,String label,long votes) {}
    record DailyParticipation(String day,long ballots) {}
    record Results(long ballots,List<Count> options,Long eligible,Double averageRating,List<DailyParticipation> participation) {}
    record HistoryEntry(Receipt receipt,String categoryId,Poll.Status status,boolean canViewResults) {}
    record History(List<HistoryEntry> items,long total,int page,long participated,long active,long closed) {}

    private final VoteSubmission submission;
    private final VoteQueries queries;
    private final ApplicationEventPublisher events;
    VotingApi(VoteSubmission submission,VoteQueries queries,ApplicationEventPublisher events) {
        this.submission=submission;
        this.queries=queries;
        this.events=events;
    }

    @PostMapping("/polls/{id}/votes")
    ResponseEntity<Receipt> submit(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,
                                   @RequestHeader("Idempotency-Key") String key,@Valid @RequestBody Submission body) {
        if(!key.matches(UUID_PATTERN))throw PollApi.bad("Use a UUID for the idempotency key.");
        var result=submission.submit(id,jwt.getSubject(),key,body.optionIds());
        if(!result.replay())events.publishEvent(new ResultsChanged(resourceType(),id));
        return ResponseEntity.status(result.replay()?HttpStatus.OK:HttpStatus.CREATED).body(result.receipt());
    }

    @GetMapping("/polls/{id}/voting-status")
    Status status(@AuthenticationPrincipal Jwt jwt,@PathVariable String id) {
        return queries.status(id,jwt.getSubject());
    }

    @GetMapping("/polls/{id}/results")
    Results results(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,
                    @RequestParam(required=false) LocalDate from,@RequestParam(required=false) LocalDate to) {
        LocalDate today=LocalDate.now(ZoneOffset.UTC);
        LocalDate end=to==null?today:to;
        LocalDate start=from==null?end.minusDays(29):from;
        if(start.isAfter(end)||start.plusDays(89).isBefore(end)||end.isAfter(today))
            throw PollApi.bad("Choose a date range of up to 90 days ending today or earlier.");
        return queries.results(id,jwt.getSubject(),start,end);
    }

    @PostMapping("/polls/{id}/publish-results")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void publishResults(@AuthenticationPrincipal Jwt jwt,@PathVariable String id) {
        queries.publishResults(id,jwt.getSubject());
        events.publishEvent(new ResultsChanged(resourceType(),id));
    }

    @Override
    public String resourceType() { return "poll"; }

    @Override
    public void checkResultAccess(String id, Jwt jwt) {
        if (!queries.status(id, jwt.getSubject()).canViewResults())
            throw PollApi.error(HttpStatus.FORBIDDEN, "Results are unavailable to this account.");
    }

    @GetMapping("/users/me/vote-receipts/{id}")
    Receipt receipt(@AuthenticationPrincipal Jwt jwt,@PathVariable String id) {
        return queries.receipt(id,jwt.getSubject());
    }

    @GetMapping("/users/me/voting-history")
    History history(@AuthenticationPrincipal Jwt jwt,@RequestParam(defaultValue="") String q,
                    @RequestParam(defaultValue="") String category,
                    @RequestParam(required=false) Instant from,@RequestParam(required=false) Instant to,
                    @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="12") int size) {
        return queries.history(jwt.getSubject(),q,category,from,to,page,size);
    }
}
