package com.votely.poll;

import static com.votely.poll.Poll.*;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
@Profile("!preview")
@EnableScheduling
class PollApi {
    record Choice(@NotBlank @Size(max=150) String label, @Size(max=36) String imageKey) {}
    record Draft(@NotNull @Size(max=200) String question, @NotNull @Size(max=2000) String description,
                 @NotBlank @Size(max=30) String categoryId, @NotNull Type type, @NotNull Visibility visibility,
                 @NotNull PollSettings.Results resultVisibility, @Min(1) @Max(12) int maxSelections,
                 Instant opensAt, Instant closesAt, @NotNull @Size(max=12) List<@Valid @NotNull Choice> options,
                 @NotNull @Size(max=100) List<@Email @Size(max=254) @NotBlank String> eligibleEmails,
                 Long revision, Boolean anonymous, @Min(1) @Max(12) Integer minSelections) {}
    record Item(String id, String question, String description, String categoryId, Type type,
                Status status, Visibility visibility, Instant opensAt, Instant closesAt, Instant createdAt,
                String creator, long revision) {}
    record BallotOption(String id, String label, String imageKey) {}
    record Detail(Item poll, List<BallotOption> options, PollSettings.Results resultVisibility, int maxSelections,
                  List<String> eligibleEmails, boolean owner, boolean anonymous, int minSelections) {}
    record CategoryItem(String id, String name) {}
    record Listing(List<Item> items, long total, int page, int pages) {}

    private final Polls polls;
    private final Categories categories;
    private final Options options;
    private final Settings settings;
    private final Eligibility eligibility;
    private final Images images;
    private final JdbcTemplate jdbc;
    private final PollImageStorage storage;

    PollApi(Polls polls, Categories categories, Options options, Settings settings, Eligibility eligibility,
            Images images, JdbcTemplate jdbc, PollImageStorage storage) {
        this.polls = polls;
        this.categories = categories;
        this.options = options;
        this.settings = settings;
        this.eligibility = eligibility;
        this.images = images;
        this.jdbc = jdbc;
        this.storage = storage;
    }

    @GetMapping("/categories")
    List<CategoryItem> categories() {
        return categories.findAll(Sort.by("name")).stream().map(c -> new CategoryItem(c.id,c.name)).toList();
    }

    @GetMapping("/polls")
    @Transactional(readOnly = true)
    Listing discover(@RequestParam(defaultValue="") String q, @RequestParam(defaultValue="") String category,
                     @RequestParam(required=false) Status status, @RequestParam(defaultValue="latest") String sort,
                     @RequestParam(defaultValue="0") int page, @RequestParam(defaultValue="12") int size) {
        return listing(null,q,category,status,sort,page,size);
    }

    @GetMapping("/users/me/polls")
    @Transactional(readOnly = true)
    Listing mine(@AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue="") String q,
                 @RequestParam(required=false) Status status, @RequestParam(defaultValue="latest") String sort,
                 @RequestParam(defaultValue="0") int page, @RequestParam(defaultValue="12") int size) {
        return listing(jwt.getSubject(),q,"",status,sort,page,size);
    }

    @GetMapping("/polls/{id}")
    @Transactional(readOnly = true)
    Detail read(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        var poll = readable(id,jwt);
        return detail(poll,owner(poll,jwt));
    }

    @PostMapping("/polls")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Detail create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Draft body) {
        var poll = new Poll();
        poll.id = UUID.randomUUID().toString();
        poll.ownerId = jwt.getSubject();
        poll.createdAt = now();
        poll.status = Status.DRAFT;
        save(poll,body);
        return detail(poll,true);
    }

    @PatchMapping("/polls/{id}")
    @Transactional
    Detail update(@AuthenticationPrincipal Jwt jwt, @PathVariable String id, @Valid @RequestBody Draft body) {
        var poll = owned(id,jwt);
        requireStatus(poll,Status.DRAFT);
        if (body.revision == null || body.revision != poll.revision) throw error(HttpStatus.CONFLICT,"This draft changed. Reload it before saving.");
        save(poll,body);
        return detail(poll,true);
    }

    @PostMapping("/polls/{id}/publish")
    @Transactional
    Detail publish(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        var poll = owned(id,jwt);
        requireStatus(poll,Status.DRAFT);
        var current = now();
        var answers = options.findByPollIdOrderByPositionIndex(id);
        var config = settings.findById(id).orElseThrow();
        if (poll.question.isBlank()) throw bad("Enter a question.");
        if (answers.size() < 2) throw bad("Add at least two options.");
        if (poll.visibility == Visibility.PRIVATE && eligibility.users(id).isEmpty()) throw bad("Add at least one eligible voter.");
        if (poll.type == Type.IMAGE && answers.stream().anyMatch(answer -> answer.imageKey == null)) throw bad("Upload an image for each option.");
        if (poll.type == Type.MULTIPLE && (config.maxSelections < 2 || config.maxSelections > answers.size()))
            throw bad("Choose a selection limit between two and the number of answers.");
        if (poll.opensAt == null || poll.opensAt.isBefore(current)) poll.opensAt = current;
        if (poll.closesAt != null && !poll.closesAt.isAfter(poll.opensAt)) throw bad("Closing time must be after opening.");
        poll.status = poll.opensAt.isAfter(current) ? Status.SCHEDULED : Status.ACTIVE;
        return transition(poll);
    }

    @PostMapping("/polls/{id}/close")
    @Transactional
    Detail close(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        var poll = owned(id,jwt);
        requireStatus(poll,Status.ACTIVE);
        poll.status = Status.CLOSED;
        poll.closesAt = now();
        return transition(poll);
    }

    @PostMapping("/polls/{id}/archive")
    @Transactional
    Detail archive(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        var poll = owned(id,jwt);
        requireStatus(poll,Status.CLOSED);
        poll.status = Status.ARCHIVED;
        return transition(poll);
    }

    @DeleteMapping("/polls/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        var poll = owned(id,jwt);
        requireStatus(poll,Status.DRAFT);
        var stored = images.findByPollId(id).stream().map(image -> image.id).toList();
        polls.delete(poll);
        storage.afterCommit(() -> stored.forEach(storage::remove));
    }

    @PostMapping(value="/polls/{id}/images", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Map<String,String> upload(@AuthenticationPrincipal Jwt jwt, @PathVariable String id, @RequestParam MultipartFile file) {
        var poll = owned(id,jwt);
        requireStatus(poll,Status.DRAFT);
        if (poll.type != Type.IMAGE) throw bad("Choose image poll first.");
        if (images.countByPollId(id) >= 24) throw bad("This draft has reached its image limit.");
        var image = new PollImage();
        image.id = storage.write(file);
        image.pollId = id;
        image.createdAt = now();
        storage.onRollback(() -> storage.remove(image.id));
        images.save(image);
        return Map.of("imageKey",image.id);
    }

    @GetMapping("/polls/{id}/images/{key}")
    @Transactional(readOnly=true)
    ResponseEntity<org.springframework.core.io.Resource> image(@AuthenticationPrincipal Jwt jwt, @PathVariable String id, @PathVariable String key) {
        var poll = readable(id,jwt);
        if (!images.findById(key).filter(img -> img.pollId.equals(id)).isPresent()
                || (!owner(poll,jwt) && options.findByPollIdOrderByPositionIndex(id).stream().noneMatch(o -> key.equals(o.imageKey)))) throw missing();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.IMAGE_PNG).body(storage.read(key));
    }

    @Scheduled(fixedDelayString = "${votely.polls.lifecycle-interval-ms:30000}")
    @Transactional
    public void advance() {
        var current = now();
        polls.closeDue(Status.SCHEDULED,Status.CLOSED,current);
        polls.closeDue(Status.ACTIVE,Status.CLOSED,current);
        polls.openDue(Status.SCHEDULED,Status.ACTIVE,current);
    }

    private Listing listing(String user,String q,String category,Status status,String sort,int page,int size) {
        if (page < 0 || size < 1 || size > 50 || q.length() > 200) throw bad("Invalid search or page.");
        var order = switch (sort) {
            case "latest" -> Sort.by(Sort.Direction.DESC,"createdAt","id");
            case "closing" -> Sort.by(Sort.Direction.ASC,"closesAt","id");
            case "updated" -> Sort.by(Sort.Direction.DESC,"updatedAt","id");
            default -> throw bad("Unsupported sort.");
        };
        var current = now();
        var result = polls.findAll((root, query, cb) -> {
            var clauses = new ArrayList<jakarta.persistence.criteria.Predicate>();
            var stored = root.<Status>get("status");
            var window = stored.in(Status.SCHEDULED,Status.ACTIVE);
            var expired = cb.lessThanOrEqualTo(root.<Instant>get("closesAt"),current);
            var future = cb.greaterThan(root.<Instant>get("opensAt"),current);
            var effective = cb.<Status>selectCase().when(cb.and(window,expired),Status.CLOSED)
                    .when(cb.and(window,future),Status.SCHEDULED).when(window,Status.ACTIVE).otherwise(stored);
            if (user == null) {
                clauses.add(cb.equal(root.get("visibility"),Visibility.PUBLIC));
                clauses.add(effective.in(Status.ACTIVE,Status.CLOSED));
            } else clauses.add(cb.equal(root.get("ownerId"),user));
            if (status != null) clauses.add(cb.equal(effective,status));
            if (!category.isBlank()) clauses.add(cb.equal(root.get("categoryId"),category));
            if (!q.isBlank()) {
                var pattern = "%" + q.strip().toLowerCase(Locale.ROOT).replace("!","!!").replace("%","!%").replace("_","!_") + "%";
                clauses.add(cb.or(cb.like(cb.lower(root.get("question")),pattern,'!'),cb.like(cb.lower(root.get("description")),pattern,'!')));
            }
            return cb.and(clauses.toArray(jakarta.persistence.criteria.Predicate[]::new));
        },PageRequest.of(page,size,order));
        return new Listing(result.getContent().stream().map(p -> item(p,current)).toList(),result.getTotalElements(),page,result.getTotalPages());
    }

    private void save(Poll poll,Draft body) {
        if (!categories.existsById(body.categoryId)) throw bad("Choose an existing category.");
        if (body.opensAt != null && body.closesAt != null && !body.closesAt.isAfter(body.opensAt)) throw bad("Closing time must be after opening.");
        var answers = switch (body.type) {
            case YES_NO -> List.of(new Choice("Yes",null), new Choice("No",null));
            case STAR -> List.of(new Choice("1 star",null),new Choice("2 stars",null),new Choice("3 stars",null),new Choice("4 stars",null),new Choice("5 stars",null));
            default -> body.options;
        };
        var distinct = new HashSet<String>();
        for (var answer : answers) {
            if (!distinct.add(answer.label.strip().toLowerCase(Locale.ROOT))) throw bad("Options must be distinct.");
            if (answer.imageKey != null && (body.type != Type.IMAGE || images.findById(answer.imageKey)
                    .filter(img -> img.pollId.equals(poll.id)).isEmpty())) throw bad("Choose an image uploaded to this poll.");
        }
        var voters = new LinkedHashSet<String>();
        if (body.visibility == Visibility.PRIVATE) {
            for (var address : body.eligibleEmails) {
                var ids = jdbc.queryForList("select id from users where email = ? and status = 'ACTIVE' and email_verified = TRUE",
                        String.class,address.strip().toLowerCase(Locale.ROOT));
                if (ids.isEmpty()) throw bad("Each eligible address must belong to an active, verified account.");
                voters.add(ids.getFirst());
            }
        }
        poll.question = body.question.strip();
        poll.description = body.description.strip();
        poll.categoryId = body.categoryId;
        poll.type = body.type;
        poll.visibility = body.visibility;
        poll.opensAt = body.opensAt;
        poll.closesAt = body.closesAt;
        var nextUpdate = now();
        poll.updatedAt = poll.updatedAt != null && !nextUpdate.isAfter(poll.updatedAt) ? poll.updatedAt.plus(1,ChronoUnit.MICROS) : nextUpdate;
        polls.saveAndFlush(poll);
        options.clear(poll.id);
        eligibility.clear(poll.id);
        for (int i=0;i<answers.size();i++) {
            var choice = answers.get(i);
            var option = new PollOption();
            option.id = UUID.randomUUID().toString(); option.pollId = poll.id; option.positionIndex = i;
            option.label = choice.label.strip(); option.imageKey = choice.imageKey;
            options.save(option);
        }
        voters.forEach(id -> { var voter = new EligibleVoter(); voter.id = new EligibleVoter.Key(poll.id,id); eligibility.save(voter); });
        var config = new PollSettings();
        config.pollId = poll.id; config.resultVisibility = body.resultVisibility;
        config.maxSelections = body.type == Type.MULTIPLE ? body.maxSelections : 1;
        config.minSelections = body.type == Type.MULTIPLE && body.minSelections != null ? body.minSelections : 1;
        if (config.minSelections > config.maxSelections) throw bad("Minimum selections cannot exceed maximum selections.");
        config.anonymous = body.anonymous == null || body.anonymous;
        settings.save(config);
    }

    private Detail transition(Poll poll) {
        poll.updatedAt=now();
        polls.flush();
        return detail(poll,true);
    }

    private Poll owned(String id,Jwt jwt) {
        return polls.lock(id).filter(p -> owner(p,jwt)).orElseThrow(PollApi::missing);
    }

    private Poll readable(String id,Jwt jwt) {
        var p = polls.findById(id).orElseThrow(PollApi::missing);
        if (owner(p,jwt)) return p;
        var status = p.effectiveStatus(now());
        if (status == Status.DRAFT || status == Status.SCHEDULED || status == Status.ARCHIVED) throw missing();
        if (p.visibility == Visibility.PUBLIC || jwt != null && eligibility.existsById(new EligibleVoter.Key(id,jwt.getSubject()))) return p;
        throw missing();
    }

    private Detail detail(Poll p,boolean owner) {
        var c = settings.findById(p.id).orElseThrow();
        var emails = owner ? jdbc.queryForList("select u.email from users u join poll_eligible_voters e on e.user_id=u.id where e.poll_id=? order by u.email",String.class,p.id) : List.<String>of();
        return new Detail(item(p,now()),options.findByPollIdOrderByPositionIndex(p.id).stream().map(o -> new BallotOption(o.id,o.label,o.imageKey)).toList(),
                c.resultVisibility,c.maxSelections,emails,owner,c.anonymous,c.minSelections);
    }

    private Item item(Poll p,Instant current) {
        var creator = jdbc.queryForObject("select full_name from users where id=?",String.class,p.ownerId);
        return new Item(p.id,p.question,p.description,p.categoryId,p.type,p.effectiveStatus(current),p.visibility,
                p.opensAt,p.closesAt,p.createdAt,creator,p.revision);
    }

    private static boolean owner(Poll p,Jwt jwt) { return jwt != null && p.ownerId.equals(jwt.getSubject()); }
    private static void requireStatus(Poll p,Status status) {
        if (p.effectiveStatus(now()) != status) throw error(HttpStatus.CONFLICT,"This action is unavailable for the current poll status.");
    }
    static Instant now() { return Instant.now().truncatedTo(ChronoUnit.MICROS); }
    static ResponseStatusException bad(String message) { return error(HttpStatus.BAD_REQUEST,message); }
    static ResponseStatusException missing() { return error(HttpStatus.NOT_FOUND,"Poll or image not found."); }
    static ResponseStatusException error(HttpStatus status,String message) { return new ResponseStatusException(status,message); }
}
