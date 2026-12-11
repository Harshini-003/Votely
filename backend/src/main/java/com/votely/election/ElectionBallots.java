package com.votely.election;

import static com.votely.election.ElectionApi.*;
import static com.votely.election.Election.State.*;
import com.votely.live.ResultAccess;
import com.votely.live.ResultsChanged;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.annotation.Propagation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
@Profile("!preview")
class ElectionBallots implements ResultAccess {
    private static final String UUID="[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}";
    record Selection(@NotBlank @Pattern(regexp=UUID) String positionId,@NotNull @Size(max=20) List<@Pattern(regexp=UUID) @NotNull String> candidateIds){}
    record BallotRequest(@NotEmpty @Size(max=20) List<@Valid @NotNull Selection> positions){}
    record Receipt(String id,String electionId,String title){}
    record Status(Election.State state,boolean eligible,boolean canVote,Receipt receipt){}
    record Ballot(List<Position> positions,List<NominationApi.Candidate> candidates){}
    record CandidateTally(String id,String name,long votes,double percent){}
    record PositionResult(String id,String name,int seats,long abstentions,List<CandidateTally> candidates,
                          List<String> winners,List<String> boundaryTie){}
    record Results(long ballots,long eligible,double turnout,List<PositionResult> positions){}
    record TieResolution(@NotEmpty @Size(max=20) List<@Pattern(regexp=UUID) @NotNull String> candidateIds,
                         @NotBlank @Size(max=500) String reason){}
    private record Prior(String receipt,String key,String digest){}
    private record Outcome(Receipt receipt,boolean retry){}
    private final ElectionApi core;
    private final NominationApi nominations;
    private final TransactionTemplate tx;
    private final SecretKeySpec secret;
    private final ApplicationEventPublisher events;
    ElectionBallots(ElectionApi core,NominationApi nominations,TransactionTemplate tx,SecretKeySpec secret,ApplicationEventPublisher events){
        this.core=core;this.nominations=nominations;this.tx=tx;this.secret=secret;this.events=events;
    }

    @GetMapping("/elections/{id}/voting-status")
    @Transactional(readOnly=true)
    Status status(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){
        var e=core.readable(id,jwt.getSubject());
        var prior=prior(id,jwt.getSubject());
        boolean eligible=core.eligible(id,jwt.getSubject())&&core.active(jwt.getSubject());
        var state=e.effective(now());
        return new Status(state,eligible,eligible&&state==VOTING_OPEN&&prior.isEmpty(),prior.map(p->receipt(e,p.receipt)).orElse(null));
    }

    @GetMapping("/elections/{id}/ballot")
    @Transactional(readOnly=true)
    Ballot ballot(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){
        var e=core.readable(id,jwt.getSubject());
        if(!e.ownerId.equals(jwt.getSubject()))checkVoter(e,jwt.getSubject());
        return new Ballot(core.positions(id),nominations.approved(id));
    }

    @PostMapping("/elections/{id}/ballots")
    ResponseEntity<Receipt> submit(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,
            @RequestHeader("Idempotency-Key") String key,@Valid @RequestBody BallotRequest request){
        if(!key.matches(UUID))throw bad("Use a UUID idempotency key.");
        var voter=jwt.getSubject();var digest=digest(id,voter,key,request);
        Outcome result;
        try{
            result=tx.execute(status->{
                var e=core.elections().vote(id).orElseThrow(ElectionApi::missing);
                core.checkVisible(e,voter);
                var existing=prior(id,voter);
                if(existing.isPresent())return retry(e,existing.get(),key,digest);
                checkVoter(e,voter);
                validate(e,request);
                var receiptId=id();
                core.jdbc().update("insert into election_participation(election_id,voter_id,receipt_id,request_key,request_digest) values (?,?,?,?,?)",
                    e.id,voter,receiptId,key,digest);
                var ballotId=id();
                core.jdbc().update("insert into election_ballots(id,election_id) values (?,?)",ballotId,e.id);
                for(var position:request.positions)for(var candidate:position.candidateIds)
                    core.jdbc().update("insert into election_ballot_selections(ballot_id,election_id,position_id,candidate_id) values (?,?,?,?)",
                        ballotId,e.id,position.positionId,candidate);
                return new Outcome(receipt(e,receiptId),false);
            });
        }catch(DuplicateKeyException race){
            result=tx.execute(status->retry(core.readable(id,voter),prior(id,voter).orElseThrow(()->race),key,digest));
        }
        if(!result.retry)events.publishEvent(new ResultsChanged(resourceType(),id));
        return ResponseEntity.status(result.retry?HttpStatus.OK:HttpStatus.CREATED).body(result.receipt);
    }

    @GetMapping("/users/me/election-history")
    @Transactional(readOnly=true)
    List<Receipt> history(@AuthenticationPrincipal Jwt jwt,@RequestParam(defaultValue="0") int page){
        if(page<0)throw bad("Invalid page.");
        return core.jdbc().query("select p.receipt_id,e.id,e.title from election_participation p join elections e on e.id=p.election_id where p.voter_id=? order by e.voting_close desc,e.id limit 25 offset ?",
            (r,n)->new Receipt(r.getString(1),r.getString(2),r.getString(3)),jwt.getSubject(),(long)page*25);
    }

    @GetMapping("/elections/{id}/results")
    @Transactional(readOnly=true)
    Results results(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){
        return tally(visibleResults(id,jwt));
    }

    private Election visibleResults(String id, Jwt jwt) {
        var e=core.readable(id,subject(jwt));
        boolean released=e.status==RESULTS_PUBLISHED || e.status==ARCHIVED &&
            core.count("select count(*) from election_audit_logs where election_id=? and action='RESULTS_PUBLISHED'",id)>0;
        if(!released&&!(e.ownerId.equals(subject(jwt))&&e.effective(now())==VOTING_CLOSED))throw missing();
        return e;
    }

    @Override
    public String resourceType() { return "election"; }

    @Override
    @Transactional(readOnly=true,propagation=Propagation.REQUIRES_NEW)
    public void checkResultAccess(String id, Jwt jwt) { visibleResults(id,jwt); }

    @PostMapping("/elections/{id}/positions/{positionId}/resolve-tie")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void resolve(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,@PathVariable String positionId,@Valid @RequestBody TieResolution input){
        var e=core.owned(id,jwt);require(e.effective(now())==VOTING_CLOSED,"Close voting before resolving ties.");
        var result=tally(e).positions.stream().filter(p->p.id.equals(positionId)).findFirst().orElseThrow(ElectionApi::missing);
        var choices=new LinkedHashSet<>(input.candidateIds);
        require(!result.boundaryTie.isEmpty()&&choices.size()==input.candidateIds.size()&&choices.size()==result.seats-result.winners.size()&&
            result.boundaryTie.containsAll(choices),"Select exactly the remaining seats from the tied candidates.");
        core.jdbc().update("insert into election_tie_resolutions(position_id,election_id) values (?,?)",positionId,id);
        choices.forEach(candidate->core.jdbc().update("insert into election_tie_winners(position_id,election_id,candidate_id) values (?,?,?)",positionId,id,candidate));
        core.audit(e,e.ownerId,"TIE_RESOLVED",positionId,input.reason);
        events.publishEvent(new ResultsChanged(resourceType(),id));
    }

    @PostMapping("/elections/{id}/publish-results")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void publish(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){
        var e=core.owned(id,jwt);require(e.effective(now())==VOTING_CLOSED,"Voting must be closed.");
        require(tally(e).positions.stream().noneMatch(p->!p.boundaryTie.isEmpty()),"Resolve ties before publishing results.");
        e.status=RESULTS_PUBLISHED;core.audit(e,e.ownerId,"RESULTS_PUBLISHED",null,null);
        events.publishEvent(new ResultsChanged(resourceType(),id));
    }

    private Results tally(Election e){
        long ballots=core.count("select count(*) from election_ballots where election_id=?",e.id);
        long eligible=core.count("select count(*) from election_eligible_voters where election_id=?",e.id);
        var results=new ArrayList<PositionResult>();
        for(var position:core.positions(e.id)){
            var counts=core.jdbc().query("""
                select n.id,n.name,count(s.ballot_id) votes from election_nominations n
                left join election_ballot_selections s on s.candidate_id=n.id and s.position_id=n.position_id and s.election_id=n.election_id
                where n.election_id=? and n.position_id=? and n.status='APPROVED'
                group by n.id,n.name order by votes desc, lower(n.name),n.id
                """,(r,n)->new CandidateTally(r.getString(1),r.getString(2),r.getLong(3),percentage(r.getLong(3),ballots)),e.id,position.id());
            var winners=new ArrayList<String>();var tied=new ArrayList<String>();
            var positive=counts.stream().filter(c->c.votes>0).toList();
            int seats=position.seats();
            if(positive.size()<=seats)positive.forEach(c->winners.add(c.id));
            else{
                long boundary=positive.get(seats-1).votes;
                positive.stream().filter(c->c.votes>boundary).forEach(c->winners.add(c.id));
                var group=positive.stream().filter(c->c.votes==boundary).map(CandidateTally::id).toList();
                if(group.size()==seats-winners.size())winners.addAll(group);
                else{
                    var resolved=core.jdbc().queryForList("select candidate_id from election_tie_winners where election_id=? and position_id=? order by candidate_id",String.class,e.id,position.id());
                    if(resolved.size()==seats-winners.size()&&group.containsAll(resolved))winners.addAll(resolved);
                    else tied.addAll(group);
                }
            }
            long chose=core.count("select count(distinct ballot_id) from election_ballot_selections where election_id=? and position_id=?",e.id,position.id());
            results.add(new PositionResult(position.id(),position.name(),seats,ballots-chose,counts,winners,tied));
        }
        return new Results(ballots,eligible,percentage(ballots,eligible),results);
    }

    private void validate(Election e,BallotRequest request){
        var positions=core.positions(e.id);
        var selected=new HashMap<String,List<String>>();
        for(var group:request.positions){
            if(selected.put(group.positionId,group.candidateIds)!=null||new HashSet<>(group.candidateIds).size()!=group.candidateIds.size())throw invalid();
        }
        if(positions.size()!=selected.size())throw invalid();
        var approved=nominations.approved(e.id);
        for(var p:positions){
            var chosen=selected.get(p.id());
            if(chosen==null||chosen.size()<p.minimum()||chosen.size()>p.maximum()||
               chosen.stream().anyMatch(id->approved.stream().noneMatch(c->c.id().equals(id)&&c.positionId().equals(p.id()))))throw invalid();
        }
    }

    private void checkVoter(Election e,String voter){
        if(!core.active(voter)||!core.eligible(e.id,voter))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Your account is not eligible.");
        require(e.effective(now())==VOTING_OPEN,"Voting is not open.");
    }
    private Optional<Prior> prior(String id,String user){
        return core.jdbc().query("select receipt_id,request_key,request_digest from election_participation where election_id=? and voter_id=?",
            (r,n)->new Prior(r.getString(1),r.getString(2),r.getString(3)),id,user).stream().findFirst();
    }
    private static Outcome retry(Election e,Prior p,String key,String digest){
        require(p.key.equals(key)&&p.digest.equals(digest),"This account already submitted a ballot.");
        return new Outcome(receipt(e,p.receipt),true);
    }
    private static Receipt receipt(Election e,String receipt){return new Receipt(receipt,e.id,e.title);}
    private static double percentage(long count,long denominator){return denominator==0?0:100.0*count/denominator;}
    private static ResponseStatusException invalid(){return new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,"Check the required selections and candidate positions.");}
    private String digest(String election,String voter,String key,BallotRequest request){
        try{
            var mac=Mac.getInstance("HmacSHA256");mac.init(secret);
            var choices=request.positions.stream().map(p->p.positionId+":"+String.join(",",p.candidateIds.stream().sorted().toList())).sorted().toList();
            return HexFormat.of().formatHex(mac.doFinal(("votely-election-v1|"+election+"|"+voter+"|"+key+"|"+String.join(";",choices)).getBytes(StandardCharsets.UTF_8)));
        }catch(java.security.GeneralSecurityException e){throw new IllegalStateException("Election digest unavailable",e);}
    }
}
