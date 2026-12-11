package com.votely.election;

import static com.votely.election.Election.State.*;
import static com.votely.election.ElectionApi.*;
import com.votely.poll.PollImageStorage;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.Resource;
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
class ElectionMedia {
    private final ElectionApi core;
    private final PollImageStorage storage;

    ElectionMedia(ElectionApi core,PollImageStorage storage){this.core=core;this.storage=storage;}

    @PostMapping(value="/cover",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    Map<String,String> cover(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@RequestParam MultipartFile file){
        var e=core.owned(electionId,jwt);
        require(e.status==DRAFT,"Cover images are frozen after publication.");
        String previous=key("select cover_key from elections where id=?",e.id);
        String next=replace(file,previous);
        core.jdbc().update("update elections set cover_key=? where id=?",next,e.id);
        return Map.of("key",next);
    }

    @GetMapping("/cover")
    @Transactional(readOnly=true)
    ResponseEntity<Resource> cover(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId){
        core.readable(electionId,subject(jwt));return image(key("select cover_key from elections where id=?",electionId));
    }

    @PostMapping(value="/nominations/{nominationId}/photo",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    Map<String,String> photo(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@PathVariable String nominationId,@RequestParam MultipartFile file){
        var e=core.elections().manage(electionId).orElseThrow(ElectionApi::missing);
        core.checkVisible(e,jwt.getSubject());
        require(e.effective(now())==NOMINATIONS_OPEN,"Nominations are closed.");
        if(core.count("select count(*) from election_nominations where id=? and election_id=? and applicant_id=? and status='PENDING'",
                nominationId,e.id,jwt.getSubject())!=1)throw missing();
        String next=replace(file,key("select photo_key from election_nominations where id=?",nominationId));
        core.jdbc().update("update election_nominations set photo_key=? where id=?",next,nominationId);
        return Map.of("key",next);
    }

    @GetMapping("/candidates/{candidateId}/photo")
    @Transactional(readOnly=true)
    ResponseEntity<Resource> photo(@AuthenticationPrincipal Jwt jwt,@PathVariable String electionId,@PathVariable String candidateId){
        var e=core.readable(electionId,subject(jwt));
        return image(key("select photo_key from election_nominations where id=? and election_id=? and (status='APPROVED' or applicant_id=? or ?=true)",
            candidateId,e.id,subject(jwt),e.ownerId.equals(subject(jwt))));
    }

    private String key(String sql,Object... args){
        var values=core.jdbc().query(sql,(r,n)->r.getString(1),args);
        return values.isEmpty()?null:values.getFirst();
    }

    private String replace(MultipartFile file,String prior){
        String next=storage.write(file);
        storage.onRollback(()->storage.remove(next));
        if(prior!=null)storage.afterCommit(()->storage.remove(prior));
        return next;
    }

    private ResponseEntity<Resource> image(String key){
        if(key==null)throw missing();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.IMAGE_PNG).body(storage.read(key));
    }
}
