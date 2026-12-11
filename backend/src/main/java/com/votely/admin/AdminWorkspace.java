package com.votely.admin;

import java.util.List;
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
@RequestMapping("/api/v1/admin")
@Profile("!preview")
@Transactional(readOnly = true)
class AdminWorkspace {
    private static final int PAGE_SIZE = 25;
    private final JdbcTemplate jdbc;

    record Overview(long users, long activeUsers, long publishedPolls, long publishedElections, boolean databaseAvailable) {}
    record User(String id, String name, String email, String status, boolean verified, boolean creator, boolean admin) {}
    record Users(List<User> items, long total, int page) {}
    record Audit(String action, String actorId, String targetId, java.time.Instant at) {}

    AdminWorkspace(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @GetMapping("/overview")
    Overview overview() {
        return new Overview(count("select count(*) from users"),
            count("select count(*) from users where status='ACTIVE'"),
            count("select count(*) from polls where status<>'DRAFT'"),
            count("select count(*) from elections where status<>'DRAFT'"), true);
    }

    @GetMapping("/users")
    Users users(@RequestParam(defaultValue="") String q, @RequestParam(defaultValue="") String status,
                @RequestParam(defaultValue="0") int page) {
        if (q.length()>150 || !List.of("", "ACTIVE", "DISABLED").contains(status) || page<0 || page>10000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid user filters.");
        String pattern = "%" + q.strip().toLowerCase(java.util.Locale.ROOT)
            .replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        String filter = """
            from users u
            where (?='' or u.status=?) and (lower(u.full_name) like ? escape '!' or lower(u.email) like ? escape '!')
            """;
        var rows = jdbc.query("""
            select u.id,u.full_name,u.email,u.status,u.email_verified,
              exists(select 1 from user_roles where user_id=u.id and role_name='CREATOR'),
              exists(select 1 from user_roles where user_id=u.id and role_name='ADMIN')
            """ + filter + " order by lower(u.full_name),u.id limit ? offset ?",
            (r, n) -> new User(r.getString(1), r.getString(2), r.getString(3), r.getString(4),
                r.getBoolean(5), r.getBoolean(6), r.getBoolean(7)), status, status, pattern, pattern, PAGE_SIZE, page * PAGE_SIZE);
        return new Users(rows, count("select count(*) " + filter, status, status, pattern, pattern), page);
    }

    @GetMapping("/audit")
    List<Audit> audit() {
        return jdbc.query("""
            select action,actor_id,target_id,created_at from admin_account_audit
            union all select action,null,user_id,created_at from authentication_audit_logs
            order by created_at desc limit 50
            """, (r,n) -> new Audit(r.getString(1),r.getString(2),r.getString(3),r.getTimestamp(4).toInstant()));
    }

    @PutMapping("/users/{id}/status")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void status(@AuthenticationPrincipal Jwt jwt, @PathVariable String id, @RequestBody StatusInput input) {
        if (!"ACTIVE".equals(input.status()) && !"DISABLED".equals(input.status()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose an account status.");
        var current = jdbc.queryForList("select status from users where id=? for update", String.class, id);
        if (current.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        if (jwt.getSubject().equals(id) || count("select count(*) from user_roles where user_id=? and role_name='ADMIN'", id)>0)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Administrator status is managed separately.");
        if (current.getFirst().equals(input.status())) return;
        jdbc.update("update users set status=?,updated_at=current_timestamp where id=?", input.status(), id);
        if ("DISABLED".equals(input.status()))
            jdbc.update("update refresh_tokens set revoked_at=current_timestamp,revocation_reason='DISABLED' where user_id=? and revoked_at is null", id);
        jdbc.update("insert into admin_account_audit(id,actor_id,target_id,action,created_at) values (?,?,?,?,current_timestamp)",
            UUID.randomUUID().toString(), jwt.getSubject(), id, "ACCOUNT_" + input.status());
    }

    private long count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Long.class, args);
    }

    record StatusInput(String status) {}
}
