package com.votely.poll;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.sql.Timestamp;
import java.util.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@Profile("!preview")
class VoteSubmission {
    record Attempt(VotingApi.Receipt receipt,boolean replay) {}
    private final Polls polls;
    private final Options options;
    private final Participations participations;
    private final VoteQueries queries;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;
    private final SecretKeySpec secret;
    private final int requestLimit;
    private final Map<String,Integer> requests=new HashMap<>();
    private long minute=-1;

    VoteSubmission(Polls polls,Options options,Participations participations,VoteQueries queries,JdbcTemplate jdbc,
                   TransactionTemplate transactions,SecretKeySpec secret,@Value("${VOTE_REQUESTS_PER_MINUTE:30}") int limit) {
        this.polls=polls;this.options=options;this.participations=participations;this.queries=queries;
        this.jdbc=jdbc;this.transactions=transactions;this.secret=secret;this.requestLimit=Math.max(1,limit);
    }

    Attempt submit(String id,String voter,String key,List<String> selections) {
        rateLimit(voter);
        var digest=digest(id,voter,key,selections);
        var account=new Participation.Key(id,voter);
        try {
            return transactions.execute(tx->persist(account,key,digest,selections));
        } catch(DuplicateKeyException error) {
            return transactions.execute(tx->{
                var prior=participations.findById(account).orElseThrow(()->error);
                return replay(prior,polls.findById(id).orElseThrow(PollApi::missing),key,digest);
            });
        }
    }

    private Attempt persist(Participation.Key account,String key,String digest,List<String> selections) {
        var poll=polls.lockForVote(account.pollId()).orElseThrow(PollApi::missing);
        var scope=queries.scope(poll,account.voterId());
        if(!queries.activeAccount(account.voterId()))throw PollApi.error(HttpStatus.FORBIDDEN,"Your account must be active and email verified.");
        var prior=participations.findById(account);
        if(prior.isPresent())return replay(prior.get(),poll,key,digest);
        if(!scope.eligible())throw PollApi.error(HttpStatus.FORBIDDEN,"You are not eligible to vote in this poll.");
        var now=PollApi.now();
        var state=poll.effectiveStatus(now);
        if(state==Poll.Status.SCHEDULED || state==Poll.Status.DRAFT)throw PollApi.error(HttpStatus.CONFLICT,"This poll has not opened.");
        if(state!=Poll.Status.ACTIVE)throw PollApi.error(HttpStatus.CONFLICT,"This poll is closed.");
        var allowed=options.findByPollIdOrderByPositionIndex(poll.id).stream().map(o->o.id).toList();
        int min=poll.type==Poll.Type.MULTIPLE?scope.config().minSelections:1;
        int max=poll.type==Poll.Type.MULTIPLE?scope.config().maxSelections:1;
        if(selections.size()<min || selections.size()>max || new HashSet<>(selections).size()!=selections.size() || !allowed.containsAll(selections))
            throw PollApi.error(HttpStatus.UNPROCESSABLE_ENTITY,"Choose valid, distinct options within this poll’s selection limits.");
        var receipt=new VotingApi.Receipt(uuid(),poll.id,poll.question,now);
        jdbc.update("insert into voter_participation(poll_id,voter_id,receipt_id,idempotency_key,request_digest,submitted_at) values (?,?,?,?,?,?)",
                poll.id,account.voterId(),receipt.id(),key,digest,Timestamp.from(now));
        String ballot=uuid();
        jdbc.update("insert into votes(id,poll_id,attributed_voter_id) values (?,?,?)",ballot,poll.id,scope.config().anonymous?null:account.voterId());
        for(String option:selections)jdbc.update("insert into vote_selections(ballot_id,poll_id,option_id) values (?,?,?)",ballot,poll.id,option);
        return new Attempt(receipt,false);
    }

    private static Attempt replay(Participation p,Poll poll,String key,String digest) {
        if(!key.equals(p.idempotencyKey))throw PollApi.error(HttpStatus.CONFLICT,"You have already voted in this poll.");
        if(!digest.equals(p.requestDigest))throw PollApi.error(HttpStatus.CONFLICT,"This idempotency key was used for different selections.");
        return new Attempt(VoteQueries.receipt(p,poll),true);
    }

    private String digest(String poll,String voter,String key,List<String> selections) {
        try {
            var mac=Mac.getInstance("HmacSHA256");
            mac.init(secret);
            var canonical="votely-ballot-v1|"+poll+"|"+voter+"|"+key+"|"+String.join(",",selections.stream().sorted().toList());
            return HexFormat.of().formatHex(mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8)));
        }catch(java.security.GeneralSecurityException e){throw new IllegalStateException("Ballot digest unavailable",e);}
    }

    private synchronized void rateLimit(String voter) {
        long current=Instant.now().getEpochSecond()/60;
        if(current!=minute){minute=current;requests.clear();}
        if((!requests.containsKey(voter) && requests.size()>=50000) || requests.merge(voter,1,Integer::sum)>requestLimit)
            throw PollApi.error(HttpStatus.TOO_MANY_REQUESTS,"Too many voting attempts. Try again shortly.");
    }

    private static String uuid(){return UUID.randomUUID().toString();}
}
