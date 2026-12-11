package com.votely.poll;

import static com.votely.poll.VotingApi.*;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!preview")
@Transactional(readOnly=true)
class VoteQueries {
    record Scope(Poll poll,PollSettings config,boolean owner,boolean eligible) {}
    private final Polls polls;
    private final Settings settings;
    private final Eligibility eligibility;
    private final Participations participations;
    private final JdbcTemplate jdbc;

    VoteQueries(Polls polls,Settings settings,Eligibility eligibility,Participations participations,JdbcTemplate jdbc) {
        this.polls=polls;this.settings=settings;this.eligibility=eligibility;this.participations=participations;this.jdbc=jdbc;
    }

    Status status(String id,String voter) {
        var scope=scope(find(id),voter);
        var participated=participations.findById(new Participation.Key(id,voter));
        String state;
        if(participated.isPresent())state="ALREADY_VOTED";
        else if(!scope.eligible)state="INELIGIBLE";
        else if(!activeAccount(voter))state="VERIFICATION_REQUIRED";
        else state=switch(scope.poll.effectiveStatus(PollApi.now())){
            case ACTIVE -> "READY";
            case DRAFT,SCHEDULED -> "NOT_OPEN";
            case CLOSED,ARCHIVED -> "CLOSED";
        };
        return new Status(state,participated.map(p->receipt(p,scope.poll)).orElse(null),canView(scope,participated.isPresent()),
            scope.config.anonymous,scope.config.minSelections,scope.config.maxSelections);
    }

    Results results(String id,String voter,LocalDate from,LocalDate to) {
        var scope=scope(find(id),voter);
        if(!canView(scope,participations.existsById(new Participation.Key(id,voter))))
            throw PollApi.error(HttpStatus.FORBIDDEN,"Results are unavailable to this account.");
        var counts=jdbc.query("""
            select o.id,o.label,count(s.ballot_id)
            from poll_options o left join vote_selections s on s.option_id=o.id and s.poll_id=o.poll_id
            where o.poll_id=? group by o.id,o.label,o.position_index order by o.position_index
            """,(row,n)->new Count(row.getString(1),row.getString(2),row.getLong(3)),id);
        long ballots=jdbc.queryForObject("select count(*) from votes where poll_id=?",Long.class,id);
        Double average=null;
        if(scope.poll.type==Poll.Type.STAR && ballots>0){
            long points=0;
            for(int i=0;i<counts.size();i++)points+=(i+1L)*counts.get(i).votes();
            average=(double)points/ballots;
        }
        Long eligible=scope.poll.visibility==Poll.Visibility.PRIVATE
            ?jdbc.queryForObject("select count(*) from poll_eligible_voters where poll_id=?",Long.class,id):null;
        var participation=jdbc.query("""
            select cast(submitted_at as date) as participation_date,count(*) as ballots from voter_participation
            where poll_id=? and submitted_at>=? and submitted_at<?
            group by cast(submitted_at as date) order by participation_date
            """,(row,n)->new DailyParticipation(row.getString(1),row.getLong(2)),id,
            Timestamp.from(from.atStartOfDay().toInstant(ZoneOffset.UTC)),
            Timestamp.from(to.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC)));
        return new Results(ballots,counts,eligible,average,participation);
    }

    @Transactional
    void publishResults(String id,String voter) {
        var poll=polls.lock(id).filter(p->p.ownerId.equals(voter)).orElseThrow(PollApi::missing);
        var config=settings.findById(id).orElseThrow();
        var status=poll.effectiveStatus(PollApi.now());
        if(config.resultVisibility!=PollSettings.Results.MANUAL || (status!=Poll.Status.CLOSED && status!=Poll.Status.ARCHIVED))
            throw PollApi.error(HttpStatus.CONFLICT,"Only closed polls with creator-controlled results can publish results.");
        config.resultsPublished=true;
    }

    Receipt receipt(String id,String voter) {
        var entry=participations.findByReceiptIdAndIdVoterId(id,voter).orElseThrow(PollApi::missing);
        return receipt(entry,find(entry.id.pollId()));
    }

    History history(String voter,String q,String category,Instant from,Instant to,int page,int size) {
        if(page<0 || size<1 || size>50 || q.length()>200 || category.length()>30 || (from!=null && to!=null && !from.isBefore(to)))
            throw PollApi.bad("Invalid history filters.");
        var args=new ArrayList<Object>();
        args.add(voter);
        var where=new StringBuilder(" from voter_participation v join polls p on p.id=v.poll_id where v.voter_id=?");
        if(!q.isBlank()){
            where.append(" and lower(p.question) like ? escape '!'");
            args.add("%"+q.strip().toLowerCase(Locale.ROOT).replace("!","!!").replace("%","!%").replace("_","!_")+"%");
        }
        if(!category.isBlank()){where.append(" and p.category_id=?");args.add(category);}
        if(from!=null){where.append(" and v.submitted_at>=?");args.add(Timestamp.from(from));}
        if(to!=null){where.append(" and v.submitted_at<?");args.add(Timestamp.from(to));}
        long total=jdbc.queryForObject("select count(*)"+where,Long.class,args.toArray());
        args.add(size);args.add((long)page*size);
        var ids=jdbc.queryForList("select v.poll_id"+where+" order by v.submitted_at desc,v.receipt_id limit ? offset ?",String.class,args.toArray());
        var entries=new ArrayList<HistoryEntry>();
        for(var id:ids){
            var poll=find(id);
            var entry=participations.findById(new Participation.Key(id,voter)).orElseThrow();
            entries.add(new HistoryEntry(receipt(entry,poll),poll.categoryId,poll.effectiveStatus(PollApi.now()),canView(scope(poll,voter),true)));
        }
        String base="select count(*) from voter_participation v join polls p on p.id=v.poll_id where v.voter_id=? ";
        var now=Timestamp.from(PollApi.now());
        long participated=jdbc.queryForObject(base,Long.class,voter);
        long active=jdbc.queryForObject(base+"and p.status in ('ACTIVE','SCHEDULED') and p.opens_at<=? and (p.closes_at is null or p.closes_at>?)",Long.class,voter,now,now);
        long closed=jdbc.queryForObject(base+"and (p.status in ('CLOSED','ARCHIVED') or p.closes_at<=?)",Long.class,voter,now);
        return new History(entries,total,page,participated,active,closed);
    }

    Scope scope(Poll poll,String voter) {
        boolean owner=poll.ownerId.equals(voter);
        boolean eligible=poll.visibility==Poll.Visibility.PUBLIC || eligibility.existsById(new EligibleVoter.Key(poll.id,voter));
        if(!owner && (!eligible || poll.status==Poll.Status.DRAFT))throw PollApi.missing();
        return new Scope(poll,settings.findById(poll.id).orElseThrow(),owner,eligible);
    }

    private static boolean canView(Scope scope,boolean voted) {
        var status=scope.poll.effectiveStatus(PollApi.now());
        if(status==Poll.Status.DRAFT || status==Poll.Status.SCHEDULED)return false;
        return switch(scope.config.resultVisibility){
            case AFTER_VOTING -> voted;
            case AFTER_CLOSE -> status==Poll.Status.CLOSED || status==Poll.Status.ARCHIVED;
            case MANUAL -> scope.config.resultsPublished;
            case CREATOR_ONLY -> scope.owner;
        };
    }

    boolean activeAccount(String voter) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from users where id=? and status='ACTIVE' and email_verified=true)",Boolean.class,voter));
    }

    static Receipt receipt(Participation entry,Poll poll) {
        return new Receipt(entry.receiptId,poll.id,poll.question,entry.submittedAt);
    }

    private Poll find(String id){return polls.findById(id).orElseThrow(PollApi::missing);}
}
