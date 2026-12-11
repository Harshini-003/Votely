package com.votely.notifications;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/users/me/notifications")
@Profile("!preview")
class NotificationApi {
    private final JdbcTemplate jdbc;
    record Item(String id, String message, String link, Instant createdAt, boolean read) {}
    record Inbox(List<Item> items, long unread, boolean reminders) {}
    record Preferences(boolean reminders) {}
    record Delivery(String recipient, String resourceId, String eventId) {}

    NotificationApi(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @GetMapping
    Inbox list(@AuthenticationPrincipal Jwt jwt) {
        String user = jwt.getSubject();
        var items = jdbc.query("""
            select id,message,destination,created_at,read_at from notifications
            where user_id=? order by created_at desc,id limit 40
            """, (r,n) -> new Item(r.getString(1),r.getString(2),r.getString(3),
                r.getTimestamp(4).toInstant(), r.getTimestamp(5)!=null), user);
        long unread = jdbc.queryForObject("select count(*) from notifications where user_id=? and read_at is null",Long.class,user);
        boolean reminders = jdbc.queryForList("select reminders from notification_preferences where user_id=?",Boolean.class,user)
            .stream().findFirst().orElse(true);
        return new Inbox(items, unread, reminders);
    }

    @PutMapping("/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void read(@AuthenticationPrincipal Jwt jwt,@PathVariable String id) {
        if (jdbc.update("update notifications set read_at=coalesce(read_at,current_timestamp) where user_id=? and id=?",
            jwt.getSubject(),id)==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    @PutMapping("/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void all(@AuthenticationPrincipal Jwt jwt) {
        jdbc.update("update notifications set read_at=current_timestamp where user_id=? and read_at is null",jwt.getSubject());
    }

    @PutMapping("/preferences")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void preferences(@AuthenticationPrincipal Jwt jwt,@RequestBody Preferences input) {
        String user=jwt.getSubject();
        jdbc.queryForObject("select id from users where id=? for update",String.class,user);
        jdbc.update("delete from notification_preferences where user_id=?",user);
        jdbc.update("insert into notification_preferences(user_id,reminders) values (?,?)",user,input.reminders());
    }

    @Scheduled(fixedDelayString="${votely.notifications.interval-ms:60000}",initialDelayString="${votely.notifications.interval-ms:60000}")
    public void deliver() {
        nominations("APPROVED", "Your election nomination was approved.");
        nominations("REJECTED", "Your election nomination was declined.");
        election("VOTING_OPEN", "Election voting is open.", true);
        election("VOTING_CLOSED", "Election voting has closed.", true);
        election("RESULTS_PUBLISHED", "Election results have been published.", false);
        poll("ACTIVE", "A poll you are eligible for is open.");
        poll("CLOSED", "A poll you were eligible for has closed.");
    }

    private static final RowMapper<Delivery> DELIVERY = (r,n) ->
        new Delivery(r.getString(1),r.getString(2),r.getString(3));

    private void nominations(String state,String message) {
        var due=jdbc.query("""
            select a.applicant_id,a.election_id,a.id
            from election_nominations a
            where a.status=? and not exists (select 1 from notifications n where n.user_id=a.applicant_id
              and n.event_key=concat('nomination:',a.id,':',?))
            order by a.id limit 200
            """,DELIVERY,state,state);
        due.forEach(event -> insert(event.recipient(),"nomination:"+event.eventId()+":"+state,message,"/elections/"+event.resourceId()));
    }

    private void election(String state,String message,boolean reminder) {
        var due=jdbc.query("""
            select r.voter_id,e.id,e.id from election_eligible_voters r join elections e on e.id=r.election_id
            left join notification_preferences p on p.user_id=r.voter_id
            where e.status=? and (?=false or coalesce(p.reminders,true)=true)
              and not exists (select 1 from notifications n where n.user_id=r.voter_id
                and n.event_key=concat('election:',e.id,':',?))
            order by e.id,r.voter_id limit 200
            """,DELIVERY,state,reminder,state);
        due.forEach(event -> insert(event.recipient(),"election:"+event.eventId()+":"+state,message,"/elections/"+event.resourceId()));
    }

    private void poll(String state,String message) {
        var due=jdbc.query("""
            select r.user_id,e.id,e.id from poll_eligible_voters r join polls e on e.id=r.poll_id
            left join notification_preferences p on p.user_id=r.user_id
            where e.status=? and coalesce(p.reminders,true)=true
              and not exists (select 1 from notifications n where n.user_id=r.user_id
                and n.event_key=concat('poll:',e.id,':',?))
            order by e.id,r.user_id limit 200
            """,DELIVERY,state,state);
        due.forEach(event -> insert(event.recipient(),"poll:"+event.eventId()+":"+state,message,"/polls/"+event.resourceId()));
    }

    private void insert(String recipient,String key,String message,String link) {
        try {
            jdbc.update("insert into notifications(id,user_id,event_key,message,destination,created_at) values (?,?,?,?,?,current_timestamp)",
                UUID.randomUUID().toString(),recipient,key,message,link);
        } catch (DuplicateKeyException ignored) {
            // The same scheduled event was committed by another worker.
        }
    }
}
