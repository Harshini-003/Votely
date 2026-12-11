package com.votely.notifications;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/users/me/invitations")
@Profile("!preview")
@Transactional
class InvitationApi {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String ID = "[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}";
    private final JdbcTemplate jdbc;
    record Create(@NotNull @Pattern(regexp="poll|election") String type,
                  @NotNull @Pattern(regexp=ID) String id,
                  @NotBlank @Email @Size(max=254) String email) {}
    record Claim(@NotNull @Pattern(regexp="[A-Za-z0-9_-]{43}") String token) {}
    record Invitation(String id,String link,Instant expiresAt) {}
    record Destination(String path) {}
    record Entry(String id,String email,Instant expiresAt,boolean redeemed,boolean revoked) {}
    record Resource(String type,String id) {}

    InvitationApi(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Invitation create(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Create input) {
        String owner=jwt.getSubject();
        validateOwner(owner,input.type(),input.id());
        String recipient=jdbc.queryForList("select id from users where email=? and email_verified=true and status='ACTIVE'",
            String.class,input.email().strip().toLowerCase(Locale.ROOT)).stream().findFirst().orElseThrow(InvitationApi::unavailable);
        if(!eligible(input.type(),input.id(),recipient)) throw unavailable();
        if(jdbc.queryForObject("select count(*) from voting_invitations where owner_id=? and resource_type=? and resource_id=? and expires_at>current_timestamp and revoked_at is null and redeemed_at is null",
            Long.class,owner,input.type(),input.id())>=1000)
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"Too many pending invitations.");
        var bytes=new byte[32];
        RANDOM.nextBytes(bytes);
        String token=Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        String id=UUID.randomUUID().toString();
        Instant expires=Instant.now().plus(48,ChronoUnit.HOURS);
        jdbc.update("""
            insert into voting_invitations(id,token_hash,resource_type,resource_id,owner_id,recipient_id,expires_at) values (?,?,?,?,?,?,?)
            """,id,hash(token),input.type(),input.id(),owner,recipient,Timestamp.from(expires));
        return new Invitation(id,"/invite#"+token,expires);
    }

    @GetMapping
    List<Entry> list(@AuthenticationPrincipal Jwt jwt,@RequestParam String type,@RequestParam String id) {
        validateOwner(jwt.getSubject(),type,id);
        return jdbc.query("""
            select i.id,u.email,i.expires_at,i.redeemed_at,i.revoked_at
            from voting_invitations i join users u on u.id=i.recipient_id
            where i.owner_id=? and i.resource_type=? and i.resource_id=? order by i.expires_at desc,i.id limit 100
            """,(r,n)->new Entry(r.getString(1),r.getString(2),r.getTimestamp(3).toInstant(),r.getTimestamp(4)!=null,
                r.getTimestamp(5)!=null),jwt.getSubject(),type,id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revoke(@AuthenticationPrincipal Jwt jwt,@PathVariable String id) {
        if(jdbc.update("update voting_invitations set revoked_at=coalesce(revoked_at,current_timestamp) where id=? and owner_id=?",
                id,jwt.getSubject())==0)throw unavailable();
    }

    @PostMapping("/claim")
    Destination claim(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Claim input) {
        String digest=hash(input.token());
        String voter=jwt.getSubject();
        var resource=jdbc.query("""
            select resource_type,resource_id from voting_invitations where token_hash=? and recipient_id=? and
            expires_at>current_timestamp and revoked_at is null and redeemed_at is null for update
            """,(r,n)->new Resource(r.getString(1),r.getString(2)),digest,voter).stream().findFirst().orElseThrow(InvitationApi::unavailable);
        if(!eligible(resource.type(),resource.id(),voter))throw unavailable();
        jdbc.update("update voting_invitations set redeemed_at=current_timestamp where token_hash=?",digest);
        return new Destination("/"+resource.type()+"s/"+resource.id());
    }

    private void validateOwner(String owner,String type,String id) {
        String sql=switch(type){
            case "poll" -> "select id from polls where id=? and owner_id=? and visibility='PRIVATE' for update";
            case "election" -> "select id from elections where id=? and owner_id=? and private_election=true for update";
            default -> throw unavailable();
        };
        if(jdbc.queryForList(sql,String.class,id,owner).isEmpty())throw unavailable();
    }

    private boolean eligible(String type,String resource,String user) {
        String sql=type.equals("poll")
            ?"select count(*) from poll_eligible_voters where poll_id=? and user_id=?"
            :"select count(*) from election_eligible_voters where election_id=? and voter_id=?";
        return jdbc.queryForObject(sql,Long.class,resource,user)>0;
    }

    private static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.US_ASCII)));
        } catch(java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND,"Invitation is unavailable.");
    }
}
