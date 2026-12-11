package com.votely.election;

import static com.votely.election.Election.State.*;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.sql.Timestamp;
import java.util.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.data.domain.*;

@RestController
@RequestMapping("/api/v1")
@Profile("!preview")
@Transactional
class ElectionApi {
    enum Category { STUDENT_COUNCIL, COLLEGE_CLUB, CORPORATE, ASSOCIATION, COMMUNITY, CUSTOM }
    record Draft(@NotBlank @Size(max=200) String title, @NotBlank @Size(max=160) String organization,
                 @NotNull Category category,@NotNull @Size(max=3000) String description,@NotNull @Size(max=3000) String rules,
                 boolean privateElection, boolean allowMultipleNominations,
                 @NotNull Instant nominationOpen,@NotNull Instant nominationClose,
                 @NotNull Instant votingOpen,@NotNull Instant votingClose,Long revision) {}
    record PositionInput(@NotBlank @Size(max=100) String name,@NotNull @Size(max=1000) String description,
                         @NotNull @Size(max=1000) String eligibilityRules,@Min(1) @Max(20) int seats,
                         @Min(0) @Max(20) int minimum,@Min(1) @Max(20) int maximum) {}
    record Position(String id,String name,String description,String eligibilityRules,int seats,int minimum,int maximum,int order) {}
    record View(String id,String title,String organization,String category,String description,String rules,
                Election.State status,boolean privateElection,boolean allowMultipleNominations,boolean owner,boolean eligible,
                boolean canNominate,boolean canVote,boolean canViewResults,Instant nominationOpen,Instant nominationClose,
                Instant votingOpen,Instant votingClose,long revision,List<Position> positions,long approvedCandidates,boolean hasCover,boolean rosterEditable) {}
    record Listing(List<View> items,long total,int pages) {}
    record Reason(@NotBlank @Size(max=500) String reason) {}
    private final Elections elections;
    private final JdbcTemplate jdbc;
    ElectionApi(Elections elections,JdbcTemplate jdbc){this.elections=elections;this.jdbc=jdbc;}

    @PostMapping("/elections")
    @ResponseStatus(HttpStatus.CREATED)
    View create(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Draft input){
        var e=new Election();
        e.id=id();e.ownerId=jwt.getSubject();e.status=DRAFT;e.createdAt=now();
        edit(e,input);
        return view(e,e.ownerId);
    }

    @PatchMapping("/elections/{id}")
    View update(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,@Valid @RequestBody Draft input){
        var e=owned(id,jwt); require(e.status==DRAFT,"Only drafts can be edited.");
        require(input.revision!=null&&input.revision==e.revision,"Reload the changed draft before editing.");
        edit(e,input);return view(e,e.ownerId);
    }

    @GetMapping("/elections/{id}")
    @Transactional(readOnly=true)
    View detail(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){return view(readable(id,subject(jwt)),subject(jwt));}

    @GetMapping("/elections")
    @Transactional(readOnly=true)
    Listing discover(@RequestParam(defaultValue="") String q,@RequestParam(required=false) Category category,
                     @RequestParam(required=false) Election.State status,@RequestParam(defaultValue="0") int page){
        return listing(null,q,category,status,page);
    }

    @GetMapping("/users/me/elections")
    @Transactional(readOnly=true)
    Listing mine(@AuthenticationPrincipal Jwt jwt,@RequestParam(defaultValue="") String q,@RequestParam(defaultValue="0") int page){
        return listing(jwt.getSubject(),q,null,null,page);
    }

    @GetMapping("/elections/{id}/positions")
    @Transactional(readOnly=true)
    List<Position> readPositions(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){
        readable(id,subject(jwt));return positions(id);
    }

    @PostMapping("/elections/{id}/positions")
    @ResponseStatus(HttpStatus.CREATED)
    Position position(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,@Valid @RequestBody PositionInput input){
        var e=owned(id,jwt);require(e.status==DRAFT,"Positions are frozen after publication.");
        var current=positions(id);
        if(current.size()>=20||input.minimum>input.maximum||input.maximum>input.seats||
                current.stream().anyMatch(p->p.name.equalsIgnoreCase(input.name.strip())))throw bad("Use a unique position and selection limits within the seat count.");
        var position=new Position(id(),input.name.strip(),input.description,input.eligibilityRules,input.seats,input.minimum,input.maximum,current.size());
        jdbc.update("insert into election_positions(id,election_id,name,description,eligibility_rules,seats,minimum,maximum,display_order) values (?,?,?,?,?,?,?,?,?)",
                position.id,id,position.name,position.description,position.eligibilityRules,position.seats,position.minimum,position.maximum,position.order);
        return position;
    }

    record ReplacePositions(@NotEmpty @Size(max=20) List<@Valid @NotNull PositionInput> positions,@NotNull Long revision) {}

    @PutMapping("/elections/{id}/positions")
    View replacePositions(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,@Valid @RequestBody ReplacePositions input){
        var election=owned(id,jwt);
        require(election.status==DRAFT,"Positions are frozen after publication.");
        require(input.revision==election.revision,"Reload the changed draft before editing.");
        var distinct=new HashSet<String>();
        for(var p:input.positions){
            if(p.minimum>p.maximum||p.maximum>p.seats||!distinct.add(p.name.strip().toLowerCase(Locale.ROOT)))throw bad("Use unique names and valid selection limits.");
        }
        jdbc.update("delete from election_positions where election_id=?",id);
        for(int i=0;i<input.positions.size();i++){
            var p=input.positions.get(i);
            jdbc.update("insert into election_positions(id,election_id,name,description,eligibility_rules,seats,minimum,maximum,display_order) values (?,?,?,?,?,?,?,?,?)",
                id(),id,p.name.strip(),p.description,p.eligibilityRules,p.seats,p.minimum,p.maximum,i);
        }
        election.updatedAt=now();
        elections.flush();
        return view(election,election.ownerId);
    }

    @PostMapping("/elections/{id}/publish")
    View publish(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){
        var e=owned(id,jwt);require(e.status==DRAFT,"Only a draft can be published.");
        if(positions(id).isEmpty()||!now().isBefore(e.nominationClose))throw bad("Add positions and set a nomination deadline in the future.");
        e.status=NOMINATIONS_OPEN; audit(e,e.ownerId,"PUBLISHED",null,null);return view(e,e.ownerId);
    }

    @PostMapping("/elections/{id}/freeze")
    View freeze(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){
        var e=owned(id,jwt);require(e.effective(now())==NOMINATIONS_CLOSED,"Wait until nominations close.");
        if(!now().isBefore(e.votingClose))throw bad("The voting deadline has passed.");
        if(count("select count(*) from election_eligible_voters where election_id=?",id)==0)throw bad("Add eligible voters before freezing.");
        for(var p:positions(id)){
            if(count("select count(*) from election_nominations where position_id=? and status='APPROVED'",p.id)<p.seats)
                throw bad("Each position needs enough approved candidates to fill its seats.");
        }
        e.status=SCHEDULED;audit(e,e.ownerId,"BALLOT_FROZEN",null,null);return view(e,e.ownerId);
    }

    @PostMapping("/elections/{id}/close")
    View close(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){
        var e=owned(id,jwt);require(e.effective(now())==VOTING_OPEN,"Voting is not open.");
        e.status=VOTING_CLOSED;audit(e,e.ownerId,"VOTING_CLOSED",null,null);return view(e,e.ownerId);
    }

    @PostMapping("/elections/{id}/cancel")
    View cancel(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,@Valid @RequestBody Reason input){
        var e=owned(id,jwt);require(!Set.of(RESULTS_PUBLISHED,ARCHIVED,CANCELLED).contains(e.status),"This election cannot be cancelled.");
        e.status=CANCELLED;audit(e,e.ownerId,"CANCELLED",null,input.reason);return view(e,e.ownerId);
    }

    @PostMapping("/elections/{id}/archive")
    View archive(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){
        var e=owned(id,jwt);require(e.status==RESULTS_PUBLISHED||e.status==CANCELLED,"Publish results or cancel before archiving.");
        e.status=ARCHIVED;audit(e,e.ownerId,"ARCHIVED",null,null);return view(e,e.ownerId);
    }

    @Scheduled(fixedDelayString="${votely.elections.lifecycle-interval-ms:30000}")
    public void advance(){
        var time=Timestamp.from(now());
        jdbc.update("update elections set status='NOMINATIONS_CLOSED', revision=revision+1 where status='NOMINATIONS_OPEN' and nomination_close<=?",time);
        jdbc.update("update elections set status='VOTING_CLOSED', revision=revision+1 where status in ('SCHEDULED','VOTING_OPEN') and voting_close<=?",time);
        jdbc.update("update elections set status='VOTING_OPEN', revision=revision+1 where status='SCHEDULED' and voting_open<=? and voting_close>?",time,time);
    }

    private void edit(Election e,Draft input){
        if(!input.nominationOpen.isBefore(input.nominationClose)||input.nominationClose.isAfter(input.votingOpen)||
                !input.votingOpen.isBefore(input.votingClose)||!input.votingClose.isAfter(now()))
            throw bad("Nomination and voting dates must be in chronological order.");
        e.title=input.title.strip();e.organization=input.organization.strip();e.category=input.category.name();
        e.description=input.description;e.rules=input.rules;e.privateElection=input.privateElection;
        e.allowMultipleNominations=input.allowMultipleNominations;e.nominationOpen=input.nominationOpen;
        e.nominationClose=input.nominationClose;e.votingOpen=input.votingOpen;e.votingClose=input.votingClose;e.updatedAt=now();
        elections.saveAndFlush(e);
    }

    private Listing listing(String owner,String q,Category category,Election.State status,int page){
        if(page<0||q.length()>200)throw bad("Invalid filters.");
        var time=now();
        var result=elections.findAll((root,query,cb)->{
            var predicates=new ArrayList<jakarta.persistence.criteria.Predicate>();
            var stored=root.<Election.State>get("status");
            if(owner==null){predicates.add(cb.isFalse(root.get("privateElection")));predicates.add(cb.not(stored.in(DRAFT,ARCHIVED,CANCELLED)));}
            else predicates.add(cb.equal(root.get("ownerId"),owner));
            if(category!=null)predicates.add(cb.equal(root.get("category"),category.name()));
            if(!q.isBlank()){
                var pattern="%"+q.strip().toLowerCase(Locale.ROOT).replace("!","!!").replace("%","!%").replace("_","!_")+"%";
                predicates.add(cb.or(cb.like(cb.lower(root.get("title")),pattern,'!'),cb.like(cb.lower(root.get("organization")),pattern,'!')));
            }
            if(status!=null){
                var nominations=stored.in(NOMINATIONS_OPEN,NOMINATIONS_CLOSED);
                var voting=stored.in(SCHEDULED,VOTING_OPEN);
                var effective=cb.<Election.State>selectCase()
                        .when(cb.and(nominations,cb.lessThanOrEqualTo(root.<Instant>get("nominationClose"),time)),NOMINATIONS_CLOSED)
                        .when(cb.and(nominations,cb.greaterThan(root.<Instant>get("nominationOpen"),time)),SCHEDULED)
                        .when(nominations,NOMINATIONS_OPEN)
                        .when(cb.and(voting,cb.lessThanOrEqualTo(root.<Instant>get("votingClose"),time)),VOTING_CLOSED)
                        .when(cb.and(voting,cb.lessThanOrEqualTo(root.<Instant>get("votingOpen"),time)),VOTING_OPEN)
                        .when(voting,SCHEDULED).otherwise(stored);
                predicates.add(cb.equal(effective,status));
            }
            return cb.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
        },PageRequest.of(page,12,Sort.by(Sort.Direction.DESC,"createdAt","id")));
        return new Listing(result.stream().map(e->view(e,owner)).toList(),result.getTotalElements(),result.getTotalPages());
    }

    List<Position> positions(String id){
        return jdbc.query("select id,name,description,eligibility_rules,seats,minimum,maximum,display_order from election_positions where election_id=? order by display_order",
                (r,n)->new Position(r.getString(1),r.getString(2),r.getString(3),r.getString(4),r.getInt(5),r.getInt(6),r.getInt(7),r.getInt(8)),id);
    }

    View view(Election e,String user){
        boolean owner=e.ownerId.equals(user),eligible=eligible(e.id,user);
        var state=e.effective(now());
        return new View(e.id,e.title,e.organization,e.category,e.description,e.rules,state,e.privateElection,e.allowMultipleNominations,owner,eligible,
                user!=null&&state==NOMINATIONS_OPEN&&(!e.privateElection||eligible),eligible&&state==VOTING_OPEN,e.status==RESULTS_PUBLISHED,
                e.nominationOpen,e.nominationClose,e.votingOpen,e.votingClose,e.revision,positions(e.id),
                count("select count(*) from election_nominations where election_id=? and status='APPROVED'",e.id),
                count("select count(*) from elections where id=? and cover_key is not null",e.id)>0,owner&&rosterEditable(e));
    }

    Elections elections(){return elections;}
    JdbcTemplate jdbc(){return jdbc;}

    boolean rosterEditable(Election e){return Set.of(DRAFT,NOMINATIONS_OPEN,NOMINATIONS_CLOSED).contains(e.status);}

    Election owned(String id,Jwt jwt){return elections.manage(id).filter(e->e.ownerId.equals(jwt.getSubject())).orElseThrow(ElectionApi::missing);}
    Election readable(String id,String user){
        var e=elections.findById(id).orElseThrow(ElectionApi::missing);checkVisible(e,user);return e;
    }
    void checkVisible(Election e,String user){
        if(!e.ownerId.equals(user)&&(e.status==DRAFT||e.privateElection&&!eligible(e.id,user)))throw missing();
    }
    boolean eligible(String id,String user){return user!=null&&count("select count(*) from election_eligible_voters where election_id=? and voter_id=?",id,user)>0;}
    boolean active(String user){return count("select count(*) from users where id=? and status='ACTIVE' and email_verified=true",user)>0;}
    long count(String sql,Object... args){return jdbc.queryForObject(sql,Long.class,args);}
    void audit(Election e,String actor,String action,String subject,String reason){
        jdbc.update("insert into election_audit_logs(id,election_id,actor_id,action,subject_id,reason,created_at) values (?,?,?,?,?,?,?)",
                id(),e.id,actor,action,subject,reason,Timestamp.from(now()));
    }

    static Instant now(){return Instant.now().truncatedTo(ChronoUnit.MICROS);}
    static String id(){return UUID.randomUUID().toString();}
    static String subject(Jwt jwt){return jwt==null?null:jwt.getSubject();}
    static void require(boolean condition,String message){if(!condition)throw new ResponseStatusException(HttpStatus.CONFLICT,message);}
    static ResponseStatusException bad(String message){return new ResponseStatusException(HttpStatus.BAD_REQUEST,message);}
    static ResponseStatusException missing(){return new ResponseStatusException(HttpStatus.NOT_FOUND,"Election resource not found.");}
}
