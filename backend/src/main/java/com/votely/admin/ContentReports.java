package com.votely.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
@Profile("!preview")
class ContentReports {
    private static final String ID = "[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}";
    private final JdbcTemplate jdbc;
    record Report(@NotBlank @Pattern(regexp="poll|election") String type,
                  @NotBlank @Pattern(regexp=ID) String id,
                  @NotBlank @Size(max=500) String reason) {}
    record Entry(String id,String type,String resourceId,String reason,String status,Instant at) {}
    record Review(@NotBlank @Pattern(regexp="DISMISSED|REVIEWED") String decision) {}

    ContentReports(JdbcTemplate jdbc){this.jdbc=jdbc;}

    @PostMapping("/users/me/content-reports")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void report(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Report input){
        String voter=jwt.getSubject();
        String visibility=input.type().equals("poll")?"""
            select count(*) from polls p where p.id=? and p.status<>'DRAFT' and
                (p.visibility='PUBLIC' or p.owner_id=? or exists(select 1 from poll_eligible_voters r where r.poll_id=p.id and r.user_id=?))
            """:"""
            select count(*) from elections e where e.id=? and e.status<>'DRAFT' and
                (e.private_election=false or e.owner_id=? or exists(select 1 from election_eligible_voters r where r.election_id=e.id and r.voter_id=?))
            """;
        if (jdbc.queryForObject(visibility,Long.class,input.id(),voter,voter)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        try {
            jdbc.update("""
                insert into content_reports(id,resource_type,resource_id,reporter_id,reason,status,created_at)
                values (?,?,?,?,?,'OPEN',current_timestamp)
                """,UUID.randomUUID().toString(),input.type(),input.id(),voter,input.reason().strip());
        } catch(DuplicateKeyException ignored) {
            // An existing report for this voter and resource stays in the queue.
        }
    }

    @GetMapping("/admin/content-reports")
    List<Entry> queue(@RequestParam(defaultValue="0") int page){
        if(page<0||page>10000)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return jdbc.query("""
            select id,resource_type,resource_id,reason,status,created_at from content_reports
            order by case when status='OPEN' then 0 else 1 end,created_at desc,id limit 25 offset ?
            """,(r,n)->new Entry(r.getString(1),r.getString(2),r.getString(3),r.getString(4),r.getString(5),r.getTimestamp(6).toInstant()),page*25);
    }

    @PutMapping("/admin/content-reports/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void review(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,@Valid @RequestBody Review input){
        if(jdbc.update("""
            update content_reports set status=?,reviewer_id=?,reviewed_at=current_timestamp
            where id=? and status='OPEN'
            """,input.decision(),jwt.getSubject(),id)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
