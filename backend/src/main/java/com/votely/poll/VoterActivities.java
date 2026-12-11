package com.votely.poll;

import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/users/me")
@Profile("!preview")
class VoterActivities {
    private final JdbcTemplate jdbc;
    record Activity(String id,String title,String status) {}
    record Saved(boolean saved) {}
    record Workspace(List<Activity> eligiblePolls,List<Activity> eligibleElections,List<Activity> savedPolls) {}

    VoterActivities(JdbcTemplate jdbc){this.jdbc=jdbc;}

    @GetMapping("/voter-workspace")
    Workspace workspace(@AuthenticationPrincipal Jwt jwt){
        String voter=jwt.getSubject();
        return new Workspace(
            jdbc.query("""
                select p.id,p.question,p.status from polls p join poll_eligible_voters r on p.id=r.poll_id
                where r.user_id=? and p.status in ('ACTIVE','SCHEDULED') order by p.created_at desc limit 20
                """,(r,n)->new Activity(r.getString(1),r.getString(2),r.getString(3)),voter),
            jdbc.query("""
                select e.id,e.title,e.status from elections e join election_eligible_voters r on e.id=r.election_id
                where r.voter_id=? and e.status in ('NOMINATIONS_OPEN','NOMINATIONS_CLOSED','SCHEDULED','VOTING_OPEN')
                order by e.voting_open,e.id limit 20
                """,(r,n)->new Activity(r.getString(1),r.getString(2),r.getString(3)),voter),
            jdbc.query("""
                select p.id,p.question,p.status from polls p join saved_polls s on p.id=s.poll_id
                where s.user_id=? and p.status<>'DRAFT' and (p.visibility='PUBLIC' or p.owner_id=? or
                    exists(select 1 from poll_eligible_voters r where r.poll_id=p.id and r.user_id=?))
                order by s.saved_at desc,p.id limit 20
                """,(r,n)->new Activity(r.getString(1),r.getString(2),r.getString(3)),voter,voter,voter));
    }

    @GetMapping("/saved-polls/{id}")
    Saved saved(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){
        return new Saved(jdbc.queryForObject("""
            select count(*) from saved_polls s join polls p on p.id=s.poll_id
            where s.user_id=? and p.id=? and p.status<>'DRAFT' and (p.visibility='PUBLIC' or p.owner_id=? or
                exists(select 1 from poll_eligible_voters r where r.poll_id=p.id and r.user_id=?))
            """,Long.class,jwt.getSubject(),id,jwt.getSubject(),jwt.getSubject())>0);
    }

    @PutMapping("/saved-polls/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void save(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){
        String voter=jwt.getSubject();
        try {
            if(jdbc.update("""
                insert into saved_polls(user_id,poll_id,saved_at)
                select ?,p.id,current_timestamp from polls p where p.id=? and p.status<>'DRAFT' and
                (p.visibility='PUBLIC' or p.owner_id=? or exists(select 1 from poll_eligible_voters r where r.poll_id=p.id and r.user_id=?))
                """,voter,id,voter,voter)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        } catch(DuplicateKeyException ignored) {
            // Another request already saved the same poll.
        }
    }

    @DeleteMapping("/saved-polls/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){
        jdbc.update("delete from saved_polls where user_id=? and poll_id=?",jwt.getSubject(),id);
    }
}
