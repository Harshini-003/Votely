package com.votely.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

@SpringBootTest(properties = {"debug=false", "votely.auth.bcrypt-strength=10", "POLL_IMAGE_DIRECTORY=target/phase4-test-images"})
@AutoConfigureMockMvc(print = org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint.NONE)
@ActiveProfiles("dev")
class AuthIntegrationTest {
    private static final String PASSWORD = "sample long passphrase";
    private static final String NEW_PASSWORD = "sample updated passphrase";
    private static final String BASE = "/api/v1";
    private static final String AUTH = BASE + "/auth/";
    private static final String ME = BASE + "/users/me";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean JdbcTemplate jdbc;
    @Autowired JwtEncoder encoder;
    @MockitoBean AuthMailer mail;

    @DynamicPropertySource
    static void configureDatabase(DynamicPropertyRegistry registry) {
        String mysql = System.getenv("VOTELY_TEST_DB_URL");
        if (mysql != null && !mysql.matches("jdbc:mysql://[^/]+/[a-zA-Z0-9_]+_test(\\?.*)?")) {
            throw new IllegalArgumentException("Integration tests require a separate MySQL schema ending in _test");
        }
        registry.add("spring.datasource.url", () -> mysql == null
                ? "jdbc:h2:mem:votely_phase3;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1" : mysql);
        registry.add("spring.datasource.username", () -> mysql == null ? "sa" : System.getenv("DB_USERNAME"));
        registry.add("spring.datasource.password", () -> mysql == null ? "" : System.getenv("DB_PASSWORD"));
        registry.add("spring.flyway.user", () -> mysql == null ? "sa" : System.getenv("DB_MIGRATION_USERNAME"));
        registry.add("spring.flyway.password", () -> mysql == null ? "" : System.getenv("DB_MIGRATION_PASSWORD"));
        registry.add("votely.auth.signing-key", () -> Base64.getEncoder().encodeToString(
                (UUID.randomUUID().toString() + UUID.randomUUID()).getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    }

    @Test
    void registrationNormalizesAndHashesAndConcurrentDuplicatesStayGeneric() throws Exception {
        String email = email();
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(() -> auth("register", registration(email.toUpperCase(java.util.Locale.ROOT))).getResponse());
            var second = pool.submit(() -> auth("register", registration(email)).getResponse());
            assertThat(first.get().getStatus()).isEqualTo(202);
            assertThat(second.get().getStatus()).isEqualTo(202);
            assertThat(first.get().getContentAsString()).isEqualTo(second.get().getContentAsString());
        }
        assertThat(jdbc.queryForObject("select count(*) from users where email = ?", Long.class, email)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select password_hash from users where email = ?", String.class, email))
                .startsWith("$2").hasSize(60).isNotEqualTo(PASSWORD);
        assertThat(jdbc.queryForObject("select role_name from user_roles where user_id = ?", String.class, id(email)))
                .isEqualTo("VOTER");
    }

    @Test
    void rejectsInvalidRegistrationCsrfCrossOriginAndPublicRoleEscalation() throws Exception {
        assertThat(status(auth("register", Map.of("email", "invalid", "password", "short")))).isEqualTo(400);
        var injection = new java.util.HashMap<>(registration(email()));
        injection.put("role", "ADMIN");
        assertThat(status(auth("register", injection))).isEqualTo(400);
        assertThat(status(mvc.perform(post(AUTH + "logout")).andReturn())).isEqualTo(403);
        assertThat(status(mvc.perform(get(AUTH + "csrf").header("Origin", "https://other.invalid")).andReturn())).isEqualTo(403);
    }

    @Test
    void verifiesEmailAndRejectsBadCredentialsAndDisabledAccounts() throws Exception {
        String email = email();
        assertThat(status(auth("register", registration(email)))).isEqualTo(202);
        assertThat(status(auth("login", credentials(email, PASSWORD)))).isEqualTo(403);
        String token = sentToken(email, "verify-email");
        assertThat(status(auth("verify-email", Map.of("token", token)))).isEqualTo(200);
        assertThat(status(auth("verify-email", Map.of("token", token)))).isEqualTo(400);
        assertThat(status(auth("login", credentials(email, "wrong")))).isEqualTo(401);
        assertThat(status(auth("login", credentials(email, PASSWORD)))).isEqualTo(200);
        jdbc.update("update users set status = 'DISABLED' where email = ?", email);
        assertThat(status(auth("login", credentials(email, PASSWORD)))).isEqualTo(401);
    }

    @Test
    void rejectsExpiredVerificationAndHandlesResendAfterVerification() throws Exception {
        String email = email();
        auth("register", registration(email));
        String token = sentToken(email, "verify-email");
        jdbc.update("update email_verification_tokens set expires_at = '2000-01-01 00:00:00' where user_id = ?", id(email));
        assertThat(status(auth("verify-email", Map.of("token", token)))).isEqualTo(400);
        assertThat(status(auth("resend-verification", Map.of("email", email)))).isEqualTo(202);
        jdbc.update("update users set email_verified = true where email = ?", email);
        assertThat(status(auth("resend-verification", Map.of("email", email)))).isEqualTo(202);
    }

    @Test
    void refreshRotatesAndReplayRevokesTheWholeSession() throws Exception {
        String email = verified();
        MvcResult initial = auth("login", credentials(email, PASSWORD));
        Cookie old = session(initial);
        var fresh = auth("refresh", null, old);
        assertThat(status(fresh)).isEqualTo(200);
        assertThat(session(fresh).getValue()).isNotEqualTo(old.getValue());
        String jwt = access(fresh);
        assertThat(status(bearer(get(ME), jwt))).isEqualTo(200);
        assertThat(status(auth("refresh", null, old))).isEqualTo(401);
        assertThat(status(auth("refresh", null, session(fresh)))).isEqualTo(401);
        assertThat(status(bearer(get(ME), jwt))).isEqualTo(401);
        assertThat(jdbc.queryForObject("select count(*) from authentication_audit_logs where user_id = ? and action = 'REFRESH_REUSE'", Long.class, id(email))).isEqualTo(1);
    }

    @Test
    void rejectsExpiredAndTamperedAccessAndRevokesOnLogout() throws Exception {
        String email = verified();
        var login = auth("login", credentials(email, PASSWORD));
        String jwt = access(login);
        String family = jdbc.queryForObject("select family_id from refresh_tokens where user_id = ?", String.class, id(email));
        Instant now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer("votely-api").audience(List.of("votely-web"))
                .subject(id(email)).claim("sid", family).issuedAt(now.minusSeconds(90)).expiresAt(now.minusSeconds(30)).build();
        String expired = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
        assertThat(status(bearer(get(ME), expired))).isEqualTo(401);
        assertThat(status(bearer(get(ME), jwt.substring(0, jwt.lastIndexOf('.') + 1) + "broken"))).isEqualTo(401);
        assertThat(status(auth("logout", null, session(login)))).isEqualTo(204);
        assertThat(status(bearer(get(ME), jwt))).isEqualTo(401);
        assertThat(status(mvc.perform(get(ME)).andReturn())).isEqualTo(401);
    }

    @Test
    void onlyAnAdminCanGrantCreator() throws Exception {
        String voter = verified();
        String admin = verified();
        jdbc.update("insert into user_roles(user_id, role_name) values (?, 'ADMIN')", id(admin));
        String route = BASE + "/admin/users/" + id(voter) + "/creator";
        String voterAccess = access(auth("login", credentials(voter, PASSWORD)));
        assertThat(status(bearer(post(route), voterAccess))).isEqualTo(403);
        String adminAccess = access(auth("login", credentials(admin, PASSWORD)));
        assertThat(status(bearer(post(route), adminAccess))).isEqualTo(204);
        assertThat(tree(bearer(get(ME), voterAccess)).path("roles").toString()).contains("CREATOR");
    }

    @Test
    void profileAndPasswordChangesUpdateAccountAndInvalidateSessions() throws Exception {
        String email = verified();
        var first = auth("login", credentials(email, PASSWORD));
        var second = auth("login", credentials(email, PASSWORD));
        String jwt = access(second);
        var changed = bearer(patch(ME).contentType("application/json").content(json.writeValueAsString(
                Map.of("name", "Renamed Voter", "theme", "DARK"))), jwt);
        assertThat(tree(changed).path("name").asText()).isEqualTo("Renamed Voter");
        assertThat(tree(changed).path("theme").asText()).isEqualTo("DARK");
        assertThat(tree(changed).has("passwordHash")).isFalse();
        assertThat(tree(bearer(get(ME + "/sessions"), jwt)).size()).isEqualTo(2);
        assertThat(status(bearer(post(ME + "/sessions/sign-out-others"), jwt))).isEqualTo(204);
        assertThat(status(bearer(get(ME), access(first)))).isEqualTo(401);
        assertThat(status(bearer(post(ME + "/change-password").contentType("application/json").content(json.writeValueAsString(
                Map.of("currentPassword", "wrong", "password", NEW_PASSWORD, "confirmPassword", NEW_PASSWORD))), jwt))).isEqualTo(400);
        assertThat(status(bearer(post(ME + "/change-password").contentType("application/json").content(json.writeValueAsString(
                Map.of("currentPassword", PASSWORD, "password", NEW_PASSWORD, "confirmPassword", NEW_PASSWORD))), jwt))).isEqualTo(204);
        assertThat(status(bearer(get(ME), jwt))).isEqualTo(401);
        assertThat(status(auth("login", credentials(email, NEW_PASSWORD)))).isEqualTo(200);
    }

    @Test
    void resetIsGenericSingleUseAndRevokesExistingSessions() throws Exception {
        String email = verified();
        var initial = auth("login", credentials(email, PASSWORD));
        var forgot = auth("forgot-password", Map.of("email", email));
        var absent = auth("forgot-password", Map.of("email", email()));
        assertThat(status(forgot)).isEqualTo(202);
        assertThat(tree(forgot)).isEqualTo(tree(absent));
        var reset = Map.of("token", sentToken(email, "reset-password"), "password", NEW_PASSWORD, "confirmPassword", NEW_PASSWORD);
        assertThat(status(auth("reset-password", reset))).isEqualTo(204);
        assertThat(status(auth("reset-password", reset))).isEqualTo(400);
        assertThat(status(auth("refresh", null, session(initial)))).isEqualTo(401);
        assertThat(status(auth("login", credentials(email, PASSWORD)))).isEqualTo(401);
        assertThat(status(auth("login", credentials(email, NEW_PASSWORD)))).isEqualTo(200);
    }

    @Test
    void managesPollsWithRealRolesOwnershipAndPrivacy() throws Exception {
        String creator = verified();
        String participant = verified();
        String outsider = verified();
        jdbc.update("insert into user_roles(user_id, role_name) values (?, 'CREATOR')", id(creator));
        jdbc.update("insert into user_roles(user_id, role_name) values (?, 'CREATOR')", id(outsider));
        String owner = access(auth("login", credentials(creator, PASSWORD)));
        String voter = access(auth("login", credentials(participant, PASSWORD)));
        String other = access(auth("login", credentials(outsider, PASSWORD)));
        String path = BASE + "/polls";
        String question = "Sample poll " + UUID.randomUUID();
        var draft = new java.util.HashMap<String,Object>(Map.of(
                "question",question,"description","Sample description","type","SINGLE","categoryId","sports",
                "visibility","PRIVATE","resultVisibility","AFTER_CLOSE","maxSelections",1,
                "options",List.of(Map.of("label","Choice A"),Map.of("label","Choice B")),
                "eligibleEmails",List.of(participant)));
        assertThat(status(bearer(post(path).contentType("application/json").content(json.writeValueAsString(draft)),voter))).isEqualTo(403);
        var create = bearer(post(path).contentType("application/json").content(json.writeValueAsString(draft)),owner);
        assertThat(status(create)).isEqualTo(201);
        String item = path + "/" + tree(create).path("poll").path("id").asText();
        draft.put("revision", tree(create).path("poll").path("revision").asLong());
        assertThat(status(bearer(patch(item).contentType("application/json").content(json.writeValueAsString(draft)),other))).isEqualTo(404);
        assertThat(status(bearer(patch(item).contentType("application/json").content(json.writeValueAsString(draft)),owner))).isEqualTo(200);
        assertThat(status(bearer(patch(item).contentType("application/json").content(json.writeValueAsString(draft)),owner))).isEqualTo(409);
        assertThat(status(bearer(post(item+"/publish"),owner))).isEqualTo(200);
        assertThat(status(mvc.perform(get(item)).andReturn())).isEqualTo(404);
        assertThat(status(bearer(get(item),other))).isEqualTo(404);
        var visible = bearer(get(item),voter);
        assertThat(status(visible)).isEqualTo(200);
        assertThat(tree(visible).path("eligibleEmails").size()).isZero();
        assertThat(tree(mvc.perform(get(path).param("q",question)).andReturn()).path("total").asInt()).isZero();
        assertThat(status(bearer(delete(item),owner))).isEqualTo(409);
        assertThat(tree(bearer(post(item+"/close"),owner)).path("poll").path("status").asText()).isEqualTo("CLOSED");
        assertThat(tree(bearer(post(item+"/archive"),owner)).path("poll").path("status").asText()).isEqualTo("ARCHIVED");

        draft.remove("revision");
        draft.put("visibility","PUBLIC");
        draft.put("opensAt",Instant.now().plusSeconds(600).toString());
        draft.put("closesAt",Instant.now().plusSeconds(1200).toString());
        var second = bearer(post(path).contentType("application/json").content(json.writeValueAsString(draft)),owner);
        assertThat(status(second)).isEqualTo(201);
        String scheduledId = tree(second).path("poll").path("id").asText();
        String scheduled = path + "/" + scheduledId;
        assertThat(tree(bearer(post(scheduled+"/publish"),owner)).path("poll").path("status").asText()).isEqualTo("SCHEDULED");
        assertThat(status(mvc.perform(get(scheduled)).andReturn())).isEqualTo(404);
        jdbc.update("update polls set opens_at='2000-01-01 00:00:00' where id=?",scheduledId);
        assertThat(tree(mvc.perform(get(path).param("status","ACTIVE").param("category","sports").param("q",question)).andReturn()).path("total").asInt()).isEqualTo(1);
        jdbc.update("update polls set closes_at='2000-01-02 00:00:00' where id=?",scheduledId);
        assertThat(tree(mvc.perform(get(scheduled)).andReturn()).path("poll").path("status").asText()).isEqualTo("CLOSED");

        draft.remove("opensAt");
        draft.remove("closesAt");
        draft.put("type","IMAGE");
        var imageDraft = bearer(post(path).contentType("application/json").content(json.writeValueAsString(draft)),owner);
        assertThat(status(imageDraft)).isEqualTo(201);
        String imagePath=path+"/"+tree(imageDraft).path("poll").path("id").asText();
        var invalid = new org.springframework.mock.web.MockMultipartFile("file","unsafe.svg","image/svg+xml",new byte[]{1,2,3});
        assertThat(status(bearer(multipart(imagePath+"/images").file(invalid),owner))).isEqualTo(400);
        assertThat(status(bearer(post(imagePath+"/publish"),owner))).isEqualTo(400);
        var bytes = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(2, 2, java.awt.image.BufferedImage.TYPE_INT_RGB), "png", bytes);
        var png = new org.springframework.mock.web.MockMultipartFile("file","test.png","image/png",bytes.toByteArray());
        var uploaded = bearer(multipart(imagePath+"/images").file(png),owner);
        assertThat(status(uploaded)).isEqualTo(201);
        String image = imagePath+"/images/"+tree(uploaded).path("imageKey").asText();
        assertThat(status(bearer(get(image),owner))).isEqualTo(200);
        assertThat(status(mvc.perform(get(image)).andReturn())).isEqualTo(404);
        assertThat(status(bearer(delete(imagePath),owner))).isEqualTo(204);
        assertThat(status(bearer(get(image),owner))).isEqualTo(404);
    }

    @Test
    void concurrentVotesAreAtomicIdempotentAndPrivate() throws Exception {
        String creator = verified(), first = verified(), second = verified(), outsider = verified();
        jdbc.update("insert into user_roles(user_id,role_name) values (?,'CREATOR')", id(creator));
        String owner = access(auth("login", credentials(creator,PASSWORD)));
        String one = access(auth("login", credentials(first,PASSWORD)));
        String two = access(auth("login", credentials(second,PASSWORD)));
        String other = access(auth("login", credentials(outsider,PASSWORD)));
        var draft = new java.util.HashMap<String,Object>(Map.of(
                "question","Concurrent ballot "+UUID.randomUUID(),"description","","type","MULTIPLE","categoryId","general",
                "visibility","PRIVATE","resultVisibility","AFTER_CLOSE","maxSelections",2,
                "minSelections",2,"options",List.of(Map.of("label","A"),Map.of("label","B"),Map.of("label","C")),
                "eligibleEmails",List.of(first,second)));
        var create = bearer(post(BASE+"/polls").contentType("application/json").content(json.writeValueAsString(draft)),owner);
        assertThat(status(create)).isEqualTo(201);
        String pollId=tree(create).path("poll").path("id").asText(), route=BASE+"/polls/"+pollId;
        var options=tree(create).path("options");
        String a=options.get(0).path("id").asText(), b=options.get(1).path("id").asText(), c=options.get(2).path("id").asText();
        String key=UUID.randomUUID().toString();
        assertThat(status(bearer(post(route+"/publish"),owner))).isEqualTo(200);
        assertThat(status(vote(route,other,key,List.of(a,b)))).isEqualTo(404);
        assertThat(status(vote(route,owner,key,List.of(a,b)))).isEqualTo(403);
        assertThat(status(vote(route,one,key,List.of(a)))).isEqualTo(422);
        assertThat(status(vote(route,one,key,List.of(a,a)))).isEqualTo(422);
        assertThat(status(vote(route,one,key,List.of(a,b,c)))).isEqualTo(422);
        assertThat(status(vote(route,one,key,List.of(a,UUID.randomUUID().toString())))).isEqualTo(422);
        assertThat(jdbc.queryForObject("select count(*) from votes where poll_id=?",Long.class,pollId)).isZero();
        org.mockito.Mockito.doThrow(new org.springframework.dao.DataIntegrityViolationException("Test failure before writing selection"))
                .doCallRealMethod().when(jdbc).update(eq("insert into vote_selections(ballot_id,poll_id,option_id) values (?,?,?)"),
                        anyString(),eq(pollId),eq(a));
        assertThat(status(vote(route,one,key,List.of(a,b)))).isEqualTo(500);
        assertThat(jdbc.queryForObject("select count(*) from votes where poll_id=?",Long.class,pollId)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from voter_participation where poll_id=?",Long.class,pollId)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from vote_selections where poll_id=?",Long.class,pollId)).isZero();

        var start = new java.util.concurrent.CountDownLatch(1);
        MvcResult accepted;
        try(var pool=Executors.newFixedThreadPool(3)){
            var x=pool.submit(()->{start.await();return vote(route,one,key,List.of(a,b));});
            var y=pool.submit(()->{start.await();return vote(route,one,key,List.of(b,a));});
            var z=pool.submit(()->{start.await();return vote(route,two,UUID.randomUUID().toString(),List.of(b,c));});
            start.countDown();
            var firstResponse=x.get(20,java.util.concurrent.TimeUnit.SECONDS);
            var secondResponse=y.get(20,java.util.concurrent.TimeUnit.SECONDS);
            assertThat(List.of(status(firstResponse),status(secondResponse))).containsExactlyInAnyOrder(200,201);
            assertThat(tree(firstResponse)).isEqualTo(tree(secondResponse));
            assertThat(status(z.get(20,java.util.concurrent.TimeUnit.SECONDS))).isEqualTo(201);
            accepted=firstResponse;
        }
        String receipt=tree(accepted).path("id").asText();
        assertThat(tree(accepted).has("optionIds")).isFalse();
        assertThat(jdbc.queryForObject("select count(*) from votes where poll_id=? and attributed_voter_id is null",Long.class,pollId)).isEqualTo(2);
        assertThat(jdbc.queryForObject("select count(*) from vote_selections where poll_id=?",Long.class,pollId)).isEqualTo(4);
        assertThat(status(vote(route,one,key,List.of(a,c)))).isEqualTo(409);
        assertThat(status(vote(route,one,UUID.randomUUID().toString(),List.of(a,b)))).isEqualTo(409);
        assertThat(status(bearer(get(route+"/results"),one))).isEqualTo(403);
        assertThat(status(bearer(put(ME+"/saved-polls/"+pollId),one))).isEqualTo(204);
        assertThat(status(bearer(put(ME+"/saved-polls/"+pollId),one))).isEqualTo(204);
        assertThat(tree(bearer(get(ME+"/voter-workspace"),one)).path("savedPolls").size()).isEqualTo(1);
        assertThat(status(bearer(get(ME+"/vote-receipts/"+receipt),two))).isEqualTo(404);
        assertThat(status(bearer(get(ME+"/vote-receipts/"+receipt),one))).isEqualTo(200);
        assertThat(tree(bearer(get(ME+"/voting-history").param("category","general"),one)).path("participated").asInt()).isEqualTo(1);
        assertThat(status(bearer(post(route+"/close"),owner))).isEqualTo(200);
        var released = bearer(get(route+"/results"),one);
        assertThat(released.getResolvedException()).isNull();
        assertThat(tree(released).path("ballots").asInt()).isEqualTo(2);
        assertThat(status(vote(route,one,key,List.of(a,b)))).isEqualTo(200);
        assertThat(status(mvc.perform(post(route+"/votes")).andReturn())).isEqualTo(401);
    }

    @Test
    void acceptsAllBallotTypesAndCoordinatesWithClosing() throws Exception {
        String creator=verified(), voter=verified(), another=verified();
        jdbc.update("insert into user_roles(user_id,role_name) values (?,'CREATOR')",id(creator));
        String owner=access(auth("login",credentials(creator,PASSWORD)));
        String user=access(auth("login",credentials(voter,PASSWORD)));
        String other=access(auth("login",credentials(another,PASSWORD)));
        String foreign=null;
        for(String type:List.of("SINGLE","IMAGE","STAR","YES_NO")){
            var draft=new java.util.HashMap<String,Object>(Map.of(
                    "question","Type "+type+" "+UUID.randomUUID(),"description","","type",type,"categoryId","general",
                    "visibility","PUBLIC","resultVisibility","MANUAL","maxSelections",1,
                    "options",List.of(Map.of("label","A"),Map.of("label","B")),"eligibleEmails",List.of()));
            if(type.equals("SINGLE")) {
                draft.put("opensAt",Instant.now().plusSeconds(300).toString());
                draft.put("anonymous",false);
            }
            var create=bearer(post(BASE+"/polls").contentType("application/json").content(json.writeValueAsString(draft)),owner);
            assertThat(status(create)).isEqualTo(201);
            String pollId=tree(create).path("poll").path("id").asText(), route=BASE+"/polls/"+pollId;
            if(type.equals("IMAGE")){
                var bytes=new java.io.ByteArrayOutputStream();
                javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(2,2,java.awt.image.BufferedImage.TYPE_INT_RGB),"png",bytes);
                var png=new org.springframework.mock.web.MockMultipartFile("file","sample.png","image/png",bytes.toByteArray());
                var one=bearer(multipart(route+"/images").file(png),owner);
                var two=bearer(multipart(route+"/images").file(png),owner);
                draft.put("revision",tree(create).path("poll").path("revision").asLong());
                draft.put("options",List.of(Map.of("label","A","imageKey",tree(one).path("imageKey").asText()),Map.of("label","B","imageKey",tree(two).path("imageKey").asText())));
                create=bearer(patch(route).contentType("application/json").content(json.writeValueAsString(draft)),owner);
                assertThat(status(create)).isEqualTo(200);
            }
            int position=type.equals("STAR")?4:0;
            String option=tree(create).path("options").get(position).path("id").asText();
            assertThat(status(bearer(post(route+"/publish"),owner))).isEqualTo(200);
            if(type.equals("SINGLE")){
                assertThat(status(vote(route,user,UUID.randomUUID().toString(),List.of(option)))).isEqualTo(409);
                jdbc.update("update polls set opens_at='2000-01-01 00:00:00' where id=?",pollId);
            }
            if(foreign!=null)assertThat(status(vote(route,user,UUID.randomUUID().toString(),List.of(foreign)))).isEqualTo(422);
            foreign=option;
            assertThat(status(vote(route,user,UUID.randomUUID().toString(),List.of(option)))).isEqualTo(201);
            var gate=new java.util.concurrent.CountDownLatch(1);
            try(var pool=Executors.newFixedThreadPool(2)){
                var voting=pool.submit(()->{gate.await();return vote(route,other,UUID.randomUUID().toString(),List.of(option));});
                var closing=pool.submit(()->{gate.await();return bearer(post(route+"/close"),owner);});
                gate.countDown();
                int outcome=status(voting.get(20,java.util.concurrent.TimeUnit.SECONDS));
                assertThat(outcome).isIn(201,409);
                assertThat(status(closing.get(20,java.util.concurrent.TimeUnit.SECONDS))).isEqualTo(200);
                assertThat(jdbc.queryForObject("select count(*) from votes where poll_id=?",Long.class,pollId)).isEqualTo(outcome==201?2L:1L);
            }
            assertThat(status(vote(route,owner,UUID.randomUUID().toString(),List.of(option)))).isEqualTo(409);
            assertThat(status(bearer(get(route+"/results"),user))).isEqualTo(403);
            assertThat(status(bearer(post(route+"/publish-results"),owner))).isEqualTo(204);
            var released = bearer(get(route+"/results"),user);
            assertThat(released.getResolvedException()).isNull();
            assertThat(status(released)).isEqualTo(200);
        }
    }

    private MvcResult vote(String route,String token,String key,List<String> choices) throws Exception {
        return bearer(post(route+"/votes").header("Idempotency-Key",key).contentType("application/json")
                .content(json.writeValueAsString(Map.of("optionIds",choices))),token);
    }

    @Test
    void runsFourPositionSecretElectionAndResolvesTie() throws Exception {
        String creator=verified(), first=verified(), second=verified(), outsider=verified();
        jdbc.update("insert into user_roles(user_id,role_name) values (?,'CREATOR')",id(creator));
        String owner=access(auth("login",credentials(creator,PASSWORD)));
        String one=access(auth("login",credentials(first,PASSWORD)));
        String two=access(auth("login",credentials(second,PASSWORD)));
        String other=access(auth("login",credentials(outsider,PASSWORD)));
        var now=Instant.now();
        var draft=new java.util.HashMap<String,Object>(Map.of(
            "title","Student council "+UUID.randomUUID(),"organization","Sample college","category","STUDENT_COUNCIL",
            "description","Sample","rules","Plurality","privateElection",true,"allowMultipleNominations",true,
            "nominationOpen",now.minusSeconds(30).toString(),"nominationClose",now.plusSeconds(600).toString(),
            "votingOpen",now.plusSeconds(700).toString()));
        draft.put("votingClose",now.plusSeconds(1200).toString());
        String collection=BASE+"/elections";
        var invalid=new java.util.HashMap<>(draft);invalid.put("votingClose",now.toString());
        assertThat(status(electionJson(post(collection),owner,invalid))).isEqualTo(400);
        assertThat(status(electionJson(post(collection),one,draft))).isEqualTo(403);
        var created=electionJson(post(collection),owner,draft);
        assertThat(status(created)).isEqualTo(201);
        String election=tree(created).path("id").asText(), route=collection+"/"+election;
        var positions=new java.util.ArrayList<String>();
        for(String name:List.of("President","Vice President","Secretary","Treasurer")){
            var position=electionJson(post(route+"/positions"),owner,
                Map.of("name",name,"description","","eligibilityRules","","seats",1,"minimum",1,"maximum",1));
            assertThat(status(position)).isEqualTo(201);
            positions.add(tree(position).path("id").asText());
        }
        var csv=new org.springframework.mock.web.MockMultipartFile("file","roster.csv","text/csv",
            ("email\n"+first+"\n"+second+"\n"+second+"\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));
        var preview = bearer(multipart(route+"/eligible-voters/import").file(csv),owner);
        assertThat(preview.getResolvedException()).isNull();
        assertThat(status(preview)).isEqualTo(200);
        assertThat(tree(preview).path("duplicateRows").size()).isEqualTo(1);
        assertThat(tree(bearer(multipart(route+"/eligible-voters/import").file(csv).param("preview","false"),owner)).path("valid").asInt()).isEqualTo(2);
        assertThat(status(bearer(post(route+"/publish"),owner))).isEqualTo(200);
        assertThat(status(mvc.perform(get(route)).andReturn())).isEqualTo(404);
        assertThat(status(bearer(get(route),other))).isEqualTo(404);
        String invitations=ME+"/invitations";
        var invitation=electionJson(post(invitations),owner,Map.of("type","election","id",election,"email",first));
        assertThat(status(invitation)).isEqualTo(201);
        String inviteToken=tree(invitation).path("link").asText().split("#")[1];
        assertThat(status(electionJson(post(invitations+"/claim"),two,Map.of("token",inviteToken)))).isEqualTo(404);
        assertThat(status(electionJson(post(invitations+"/claim"),one,Map.of("token",inviteToken)))).isEqualTo(200);
        assertThat(status(electionJson(post(invitations+"/claim"),one,Map.of("token",inviteToken)))).isEqualTo(404);
        assertThat(status(electionJson(post(ME+"/content-reports"),other,Map.of("type","election","id",election,"reason","Sample content issue")))).isEqualTo(404);
        assertThat(status(electionJson(post(ME+"/content-reports"),one,Map.of("type","election","id",election,"reason","Sample content issue")))).isEqualTo(204);
        assertThat(status(bearer(get(BASE+"/admin/content-reports"),one))).isEqualTo(403);
        var notificationId=UUID.randomUUID().toString();
        jdbc.update("insert into notifications(id,user_id,event_key,message,destination,created_at) values (?,?,?,?,?,current_timestamp)",
            notificationId,id(first),"fixture:"+notificationId,"Sample reminder","/elections/"+election);
        assertThat(status(bearer(put(ME+"/notifications/"+notificationId+"/read"),two))).isEqualTo(404);
        assertThat(status(bearer(put(ME+"/notifications/"+notificationId+"/read"),one))).isEqualTo(204);
        var idea=electionJson(post(BASE+"/assistant/poll-draft"),owner,Map.of("topic","library hours"));
        assertThat(status(idea)).isEqualTo(200);
        assertThat(tree(idea).path("source").asText()).isEqualTo("TEMPLATE");
        var ballotOne=new java.util.ArrayList<Map<String,Object>>();
        var ballotTwo=new java.util.ArrayList<Map<String,Object>>();
        String presidentSecond="";
        for(String position:positions){
            var application=Map.of("positionId",position,"name","Candidate One","biography","","qualifications","","achievements","","manifesto","","goals","");
            var nominee=electionJson(post(route+"/nominations"),one,application);
            assertThat(status(nominee)).isEqualTo(201);
            assertThat(status(electionJson(post(route+"/nominations"),one,application))).isEqualTo(409);
            var candidate1=tree(nominee).path("id").asText();
            var secondApplication=new java.util.HashMap<>(application);secondApplication.put("name","Candidate Two");
            var nominee2=electionJson(post(route+"/nominations"),two,secondApplication);
            assertThat(status(nominee2)).isEqualTo(201);
            var candidate2=tree(nominee2).path("id").asText();
            assertThat(status(bearer(post(route+"/nominations/"+candidate1+"/approve"),one))).isEqualTo(403);
            assertThat(status(bearer(post(route+"/nominations/"+candidate1+"/approve"),owner))).isEqualTo(204);
            assertThat(status(bearer(post(route+"/nominations/"+candidate2+"/approve"),owner))).isEqualTo(204);
            ballotOne.add(Map.of("positionId",position,"candidateIds",List.of(candidate1)));
            ballotTwo.add(Map.of("positionId",position,"candidateIds",List.of(position.equals(positions.getFirst())?candidate2:candidate1)));
            if(position.equals(positions.getFirst()))presidentSecond=candidate2;
        }
        assertThat(status(bearer(get(route+"/results"),owner))).isEqualTo(404);
        jdbc.update("update elections set nomination_open='2000-01-01 00:00:00',nomination_close='2000-01-02 00:00:00',voting_open='2000-01-03 00:00:00' where id=?",election);
        assertThat(status(bearer(post(route+"/freeze"),owner))).isEqualTo(200);
        assertThat(status(electionJson(post(route+"/eligible-voters"),owner,Map.of("emails",List.of(outsider))))).isEqualTo(409);
        var wrong=new java.util.ArrayList<>(ballotOne);wrong.set(0,Map.of("positionId",positions.getFirst(),"candidateIds",ballotOne.get(1).get("candidateIds")));
        assertThat(status(electionJson(post(route+"/ballots").header("Idempotency-Key",UUID.randomUUID()),one,Map.of("positions",wrong)))).isEqualTo(422);
        assertThat(jdbc.queryForObject("select count(*) from election_ballots where election_id=?",Long.class,election)).isZero();
        String key=UUID.randomUUID().toString();
        var gate=new java.util.concurrent.CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(3)){
            var a=pool.submit(()->{gate.await();return electionJson(post(route+"/ballots").header("Idempotency-Key",key),one,Map.of("positions",ballotOne));});
            var b=pool.submit(()->{gate.await();return electionJson(post(route+"/ballots").header("Idempotency-Key",key),one,Map.of("positions",ballotOne));});
            var d=pool.submit(()->{gate.await();return electionJson(post(route+"/ballots").header("Idempotency-Key",UUID.randomUUID()),two,Map.of("positions",ballotTwo));});
            gate.countDown();
            var resultA=a.get(20,java.util.concurrent.TimeUnit.SECONDS);
            var resultB=b.get(20,java.util.concurrent.TimeUnit.SECONDS);
            assertThat(List.of(status(resultA),status(resultB))).containsExactlyInAnyOrder(201,200);
            assertThat(tree(resultA)).isEqualTo(tree(resultB));
            assertThat(tree(resultA).has("positions")).isFalse();
            assertThat(status(d.get(20,java.util.concurrent.TimeUnit.SECONDS))).isEqualTo(201);
        }
        assertThat(jdbc.queryForObject("select count(*) from election_ballot_selections where election_id=?",Long.class,election)).isEqualTo(8);
        assertThat(status(bearer(post(route+"/close"),owner))).isEqualTo(200);
        assertThat(status(bearer(get(route+"/results"),one))).isEqualTo(404);
        assertThat(tree(bearer(get(route+"/results"),owner)).path("positions").get(0).path("boundaryTie").size()).isEqualTo(2);
        assertThat(status(bearer(post(route+"/publish-results"),owner))).isEqualTo(409);
        assertThat(status(electionJson(post(route+"/positions/"+positions.getFirst()+"/resolve-tie"),owner,
            Map.of("candidateIds",List.of(presidentSecond),"reason","Documented test tie decision")))).isEqualTo(204);
        assertThat(status(bearer(post(route+"/publish-results"),one))).isEqualTo(403);
        assertThat(status(bearer(post(route+"/publish-results"),owner))).isEqualTo(204);
        var released = bearer(get(route+"/results"),one);
        assertThat(released.getResolvedException()).isNull();
        assertThat(tree(released).path("ballots").asInt()).isEqualTo(2);
        assertThat(tree(bearer(get(ME+"/election-history"),one)).get(0).has("candidateIds")).isFalse();
    }

    @Test
    void scopesAdministrationAndRevokesSuspendedSessions() throws Exception {
        String administrator=verified(), voter=verified();
        jdbc.update("insert into user_roles(user_id,role_name) values (?,'ADMIN')",id(administrator));
        String admin=access(auth("login",credentials(administrator,PASSWORD)));
        String user=access(auth("login",credentials(voter,PASSWORD)));
        assertThat(status(bearer(get(BASE+"/admin/overview"),user))).isEqualTo(403);
        assertThat(tree(bearer(get(BASE+"/admin/users").param("q",voter),admin)).path("total").asInt()).isEqualTo(1);
        String route=BASE+"/admin/users/"+id(voter)+"/status";
        assertThat(status(electionJson(put(route),admin,Map.of("status","DISABLED")))).isEqualTo(204);
        assertThat(status(bearer(get(ME),user))).isEqualTo(401);
        assertThat(status(electionJson(put(route),admin,Map.of("status","ACTIVE")))).isEqualTo(204);
        assertThat(status(bearer(get(ME),user))).isEqualTo(401);
        assertThat(tree(bearer(get(BASE+"/admin/audit"),admin)).findValuesAsText("action"))
            .contains("ACCOUNT_DISABLED","ACCOUNT_ACTIVE");
    }
    private MvcResult electionJson(MockHttpServletRequestBuilder request,String token,Object data)throws Exception{
        return bearer(request.contentType("application/json").content(json.writeValueAsString(data)),token);
    }

    private MvcResult auth(String path, Object body, Cookie... extra) throws Exception {
        var csrf = mvc.perform(get(AUTH + "csrf")).andReturn();
        var call = post(AUTH + path).cookie(csrf.getResponse().getCookie("XSRF-TOKEN"))
                .header("X-CSRF-TOKEN", tree(csrf).path("token").asText());
        if (extra.length > 0) call.cookie(extra);
        if (body != null) call.contentType("application/json").content(json.writeValueAsString(body));
        return mvc.perform(call).andReturn();
    }

    private MvcResult bearer(MockHttpServletRequestBuilder request, String token) throws Exception {
        return mvc.perform(request.header("Authorization", "Bearer " + token)).andReturn();
    }

    private String verified() throws Exception {
        String email = email();
        assertThat(status(auth("register", registration(email)))).isEqualTo(202);
        assertThat(status(auth("verify-email", Map.of("token", sentToken(email, "verify-email"))))).isEqualTo(200);
        return email;
    }

    private String sentToken(String email, String page) {
        var token = ArgumentCaptor.forClass(String.class);
        verify(mail).schedule(eq(email), anyString(), eq(page), token.capture());
        return token.getValue();
    }

    private static String email() { return UUID.randomUUID() + "@example.test"; }
    private String id(String email) { return jdbc.queryForObject("select id from users where email = ?", String.class, email); }
    private String access(MvcResult result) throws Exception {
        assertThat(status(result)).isEqualTo(200);
        return tree(result).path("accessToken").asText();
    }
    private JsonNode tree(MvcResult result) throws Exception { return json.readTree(result.getResponse().getContentAsByteArray()); }
    private static Cookie session(MvcResult result) { return result.getResponse().getCookie("votely_refresh"); }
    private static int status(MvcResult result) { return result.getResponse().getStatus(); }
    private static Map<String, Object> registration(String email) {
        return Map.of("name", "Sample Voter", "email", email, "password", PASSWORD, "confirmPassword", PASSWORD, "acceptTerms", true);
    }
    private static Map<String, String> credentials(String email, String password) { return Map.of("email", email, "password", password); }
}
