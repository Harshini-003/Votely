package com.votely.election;

import static com.votely.election.ElectionApi.*;
import static com.votely.election.Election.State.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/elections/{electionId}")
@Profile("!preview")
@Transactional
class NominationApi {
    record Application(@NotBlank String positionId,@NotBlank @Size(max=120) String name,
        @NotNull @Size(max=3000) String biography,@NotNull @Size(max=3000) String qualifications,
        @NotNull @Size(max=3000) String achievements,@NotNull @Size(max=3000) String manifesto,
        @NotNull @Size(max=3000) String goals,@Size(max=500) String campaignUrl) {}
    record Candidate(String id,String positionId,String name,String biography,String qualifications,String achievements,
                     String manifesto,String goals,String campaignUrl,String status,boolean hasPhoto) {}
    record Review(Candidate candidate,String rejectionReason,boolean own) {}
    record Voters(@NotEmpty @Size(max=1000) List<@Email @NotBlank @Size(max=254) String> emails) {}
    record RosterPreview(int valid,List<Integer> invalidRows,List<Integer> duplicateRows) {}
    record Voter(String id,String name,String email) {}
    private final ElectionApi core;
    NominationApi(ElectionApi core){this.core=core;}

    @PostMapping("/nominations")
    @ResponseStatus(HttpStatus.CREATED)
    Candidate nominate(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@Valid @RequestBody Application input){
        var e=core.elections().manage(electionId).orElseThrow(ElectionApi::missing);
        var user=jwt.getSubject();validateApplication(e,user,input);
        if(core.count("select count(*) from election_nominations where position_id=? and applicant_id=?",input.positionId,user)>0 ||
           !e.allowMultipleNominations&&core.count("select count(*) from election_nominations where election_id=? and applicant_id=? and status<>'WITHDRAWN'",e.id,user)>0)
            require(false,"A nomination already exists under this election’s application rules.");
        String nomination=id();
        core.jdbc().update("""
            insert into election_nominations(id,election_id,position_id,applicant_id,name,biography,qualifications,achievements,
            manifesto,goals,campaign_url,status,created_at) values (?,?,?,?,?,?,?,?,?,?,?,'PENDING',?)
            """,nomination,e.id,input.positionId,user,input.name.strip(),input.biography,input.qualifications,input.achievements,
            input.manifesto,input.goals,url(input.campaignUrl),Timestamp.from(now()));
        return candidate(e.id,nomination);
    }

    @PatchMapping("/nominations/{nominationId}")
    Candidate edit(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@PathVariable String nominationId,
                   @Valid @RequestBody Application input){
        var e=core.elections().manage(electionId).orElseThrow(ElectionApi::missing);
        validateApplication(e,jwt.getSubject(),input);
        int changed=core.jdbc().update("""
            update election_nominations set name=?,biography=?,qualifications=?,achievements=?,manifesto=?,goals=?,campaign_url=?
            where election_id=? and id=? and applicant_id=? and position_id=? and status='PENDING'
            """,input.name.strip(),input.biography,input.qualifications,input.achievements,input.manifesto,input.goals,url(input.campaignUrl),
                e.id,nominationId,jwt.getSubject(),input.positionId);
        if(changed==0)throw missing();
        return candidate(e.id,nominationId);
    }

    @PostMapping("/nominations/{nominationId}/withdraw")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void withdraw(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@PathVariable String nominationId){
        var e=core.elections().manage(electionId).orElseThrow(ElectionApi::missing);
        core.checkVisible(e,jwt.getSubject());require(e.effective(now())==NOMINATIONS_OPEN,"Nominations are closed.");
        if(core.jdbc().update("update election_nominations set status='WITHDRAWN' where election_id=? and id=? and applicant_id=? and status='PENDING'",
            e.id,nominationId,jwt.getSubject())==0)throw missing();
    }

    @GetMapping("/nominations")
    @Transactional(readOnly=true)
    List<Review> reviews(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@RequestParam(defaultValue="") String status,
                         @RequestParam(defaultValue="") String q,@RequestParam(defaultValue="0") int page){
        var e=core.readable(electionId,jwt.getSubject());
        boolean owner=e.ownerId.equals(jwt.getSubject());
        if(page<0||q.length()>120||!Set.of("","PENDING","APPROVED","REJECTED","WITHDRAWN").contains(status))throw bad("Invalid review filters.");
        String pattern="%"+q.toLowerCase(Locale.ROOT).replace("!","!!").replace("%","!%").replace("_","!_")+"%";
        return core.jdbc().query("select "+columns()+",rejection_reason,applicant_id from election_nominations where election_id=? and (?=true or applicant_id=?) and (?='' or status=?) and lower(name) like ? escape '!' order by created_at,id limit 50 offset ?",
            (r,n)->new Review(map(r),r.getString(12),jwt.getSubject().equals(r.getString(13))),e.id,owner,jwt.getSubject(),status,status,pattern,(long)page*50);
    }

    @PostMapping("/nominations/{nominationId}/approve")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void approve(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@PathVariable String nominationId){review(jwt,electionId,nominationId,"APPROVED",null);}

    @PostMapping("/nominations/{nominationId}/reject")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reject(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@PathVariable String nominationId,@Valid @RequestBody Reason input){
        review(jwt,electionId,nominationId,"REJECTED",input.reason());
    }

    @GetMapping("/candidates")
    @Transactional(readOnly=true)
    List<Candidate> candidates(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId){
        core.readable(electionId,subject(jwt));return approved(electionId);
    }

    @GetMapping("/candidates/{candidateId}")
    @Transactional(readOnly=true)
    Candidate profile(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@PathVariable String candidateId){
        core.readable(electionId,subject(jwt));
        var candidate=candidate(electionId,candidateId);
        if(!candidate.status.equals("APPROVED"))throw missing();
        return candidate;
    }

    @GetMapping("/eligible-voters")
    @Transactional(readOnly=true)
    List<Voter> roster(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@RequestParam(defaultValue="0") int page){
        var e=core.readable(electionId,jwt.getSubject());
        if(!e.ownerId.equals(jwt.getSubject()))throw missing();
        if(page<0)throw bad("Invalid page.");
        return core.jdbc().query("select u.id,u.full_name,u.email from users u join election_eligible_voters v on v.voter_id=u.id where v.election_id=? order by u.email limit 100 offset ?",
            (r,n)->new Voter(r.getString(1),r.getString(2),r.getString(3)),e.id,(long)page*100);
    }

    @PostMapping("/eligible-voters")
    RosterPreview add(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@Valid @RequestBody Voters input){
        var e=editableRoster(jwt,electionId);return importRows(e,input.emails,false);
    }

    @DeleteMapping("/eligible-voters/{voterId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@PathVariable String voterId){
        var e=editableRoster(jwt,electionId);core.jdbc().update("delete from election_eligible_voters where election_id=? and voter_id=?",e.id,voterId);
    }

    @PostMapping(value="/eligible-voters/import",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    RosterPreview csv(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@RequestParam MultipartFile file,
                      @RequestParam(defaultValue="true") boolean preview) throws java.io.IOException {
        var e=editableRoster(jwt,electionId);
        if(file.isEmpty()||file.getSize()>300000)throw bad("Upload a CSV up to 300 KB.");
        String[] lines=new String(file.getBytes(),StandardCharsets.UTF_8).replaceFirst("^\uFEFF","").split("\\R");
        if(lines.length<2||lines.length>1001||!lines[0].strip().equalsIgnoreCase("email"))throw bad("Use an email header and at most 1,000 data rows.");
        return importRows(e,Arrays.asList(lines).subList(1,lines.length),preview);
    }

    private RosterPreview importRows(Election e,List<String> emails,boolean preview){
        var invalid=new ArrayList<Integer>();var duplicate=new ArrayList<Integer>();var ids=new LinkedHashSet<String>();
        for(int i=0;i<emails.size();i++){
            String email=emails.get(i).strip().toLowerCase(Locale.ROOT);
            var accounts=email.length()<=254&&email.matches("[^\\s,@]+@[^\\s,@]+")?
                core.jdbc().queryForList("select id from users where email=? and status='ACTIVE' and email_verified=true",String.class,email):List.<String>of();
            if(accounts.isEmpty())invalid.add(i+1);
            else if(core.eligible(e.id,accounts.getFirst())||!ids.add(accounts.getFirst()))duplicate.add(i+1);
        }
        if(!preview && invalid.isEmpty())ids.forEach(id->core.jdbc().update("insert into election_eligible_voters(election_id,voter_id) values (?,?)",e.id,id));
        return new RosterPreview(ids.size(),invalid,duplicate);
    }

    private Election editableRoster(Jwt jwt,String id){
        var e=core.owned(id,jwt);require(core.rosterEditable(e),"Voter eligibility is frozen.");return e;
    }

    List<Candidate> approved(String electionId){
        return core.jdbc().query("select "+columns()+" from election_nominations where election_id=? and status='APPROVED' order by lower(name),id",
            (r,n)->map(r),electionId);
    }
    private Candidate candidate(String election,String id){
        return core.jdbc().query("select "+columns()+" from election_nominations where election_id=? and id=?",(r,n)->map(r),election,id)
            .stream().findFirst().orElseThrow(ElectionApi::missing);
    }
    private static String columns(){return "id,position_id,name,biography,qualifications,achievements,manifesto,goals,campaign_url,status,photo_key";}
    private static Candidate map(java.sql.ResultSet r)throws java.sql.SQLException{
        return new Candidate(r.getString(1),r.getString(2),r.getString(3),r.getString(4),r.getString(5),r.getString(6),r.getString(7),r.getString(8),r.getString(9),r.getString(10),r.getString(11)!=null);
    }
    private void validateApplication(Election e,String user,Application input){
        core.checkVisible(e,user);require(e.effective(now())==NOMINATIONS_OPEN,"Nominations are closed.");
        if(!core.active(user)||core.positions(e.id).stream().noneMatch(p->p.id().equals(input.positionId)))throw bad("Use an active account and a valid position.");
    }
    private void review(Jwt jwt,String electionId,String nominationId,String status,String reason){
        var e=core.owned(electionId,jwt);
        require(Set.of(NOMINATIONS_OPEN,NOMINATIONS_CLOSED).contains(e.effective(now())),"Candidate review is unavailable.");
        int changed=core.jdbc().update("update election_nominations set status=?,rejection_reason=? where id=? and election_id=? and status='PENDING' and applicant_id<>?",
            status,reason,nominationId,e.id,e.ownerId);
        require(changed==1,"Only another applicant’s pending nomination can be reviewed.");
        core.audit(e,e.ownerId,"NOMINATION_"+status,nominationId,reason);
    }
    private static String url(String value){
        if(value==null||value.isBlank())return null;
        try{
            var uri=URI.create(value.strip());
            if("https".equalsIgnoreCase(uri.getScheme())&&uri.getHost()!=null&&uri.getUserInfo()==null)return uri.toASCIIString();
        }catch(IllegalArgumentException ignored){}
        throw bad("Campaign links must be valid HTTPS addresses.");
    }
}
