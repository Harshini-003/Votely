package com.votely.auth;

import static com.votely.auth.AuthDtos.*;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

@RestController
@org.springframework.context.annotation.Profile("!preview")
@RequestMapping("/api/v1")
class AuthController {
    static final String REFRESH_COOKIE = "votely_refresh";
    private final AuthService auth;
    private final RateLimits limits;
    private final AuthSettings settings;

    AuthController(AuthService auth, RateLimits limits, AuthSettings settings) {
        this.auth = auth;
        this.limits = limits;
        this.settings = settings;
    }

    @GetMapping("/auth/csrf")
    Map<String, String> csrf(CsrfToken token) {
        return Map.of("token", token.getToken());
    }

    @PostMapping("/auth/register")
    ResponseEntity<Message> register(@Valid @RequestBody Register body, HttpServletRequest request) {
        limit("register", request, AuthService.normalizedEmail(body.email()), 30, 4);
        try {
            auth.register(body);
        } catch (DataIntegrityViolationException error) {
            Throwable cause = error;
            while (cause != null && !(cause instanceof java.sql.SQLException)) cause = cause.getCause();
            if (!(cause instanceof java.sql.SQLException sql)
                    || !(sql.getErrorCode() == 1062 || "23505".equals(sql.getSQLState()))) throw error;
        }
        return accepted("If this address can be registered, follow the verification instructions to continue.");
    }

    @PostMapping("/auth/login")
    ResponseEntity<Access> login(@Valid @RequestBody Login body, HttpServletRequest request) {
        limit("login", request, AuthService.normalizedEmail(body.email()), 50, 10);
        return issued(auth.login(body));
    }

    @PostMapping("/auth/refresh")
    ResponseEntity<Access> refresh(@CookieValue(name = REFRESH_COOKIE, required = false) String token,
                                   HttpServletRequest request) {
        limit("refresh", request, null, 360, 0);
        return issued(auth.refresh(token));
    }

    @PostMapping("/auth/logout")
    ResponseEntity<Void> logout(@CookieValue(name = REFRESH_COOKIE, required = false) String token) {
        auth.logout(token);
        return clearSession();
    }

    @PostMapping("/auth/verify-email")
    Message verify(@Valid @RequestBody TokenRequest body, HttpServletRequest request) {
        limit("verify", request, null, 50, 0);
        auth.verify(body.token());
        return new Message("Email verified. You can sign in now.");
    }

    @PostMapping("/auth/resend-verification")
    ResponseEntity<Message> resend(@Valid @RequestBody EmailRequest body, HttpServletRequest request) {
        limit("resend", request, AuthService.normalizedEmail(body.email()), 30, 3);
        auth.resend(body.email());
        return accepted("If verification is needed, follow the instructions sent to the account.");
    }

    @PostMapping("/auth/forgot-password")
    ResponseEntity<Message> forgot(@Valid @RequestBody EmailRequest body, HttpServletRequest request) {
        limit("forgot", request, AuthService.normalizedEmail(body.email()), 30, 3);
        auth.forgot(body.email());
        return accepted("If the account can be recovered, password reset instructions will be sent.");
    }

    @PostMapping("/auth/reset-password")
    ResponseEntity<Void> reset(@Valid @RequestBody ResetPassword body, HttpServletRequest request) {
        limit("reset", request, null, 30, 0);
        auth.reset(body);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/users/me")
    Profile me(@AuthenticationPrincipal Jwt jwt) {
        return auth.profileFor(jwt.getSubject());
    }

    @PatchMapping("/users/me")
    Profile update(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ProfileUpdate body) {
        return auth.updateProfile(jwt.getSubject(), body);
    }

    @PostMapping("/users/me/change-password")
    ResponseEntity<Void> change(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ChangePassword body,
                                HttpServletRequest request) {
        limit("change-password", request, jwt.getSubject(), 50, 6);
        auth.changePassword(jwt.getSubject(), body);
        return clearSession();
    }

    @GetMapping("/users/me/sessions")
    List<Session> sessions(@AuthenticationPrincipal Jwt jwt) {
        return auth.sessions(jwt.getSubject(), jwt.getClaimAsString("sid"));
    }

    @PostMapping("/users/me/sessions/sign-out-others")
    ResponseEntity<Void> signOutOthers(@AuthenticationPrincipal Jwt jwt) {
        auth.signOutOthers(jwt.getSubject(), jwt.getClaimAsString("sid"));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/admin/users/{id}/creator")
    ResponseEntity<Void> creator(@AuthenticationPrincipal Jwt jwt,
                                 @PathVariable @Pattern(regexp = "[a-f0-9-]{36}") String id) {
        auth.grantCreator(jwt.getSubject(), id);
        return ResponseEntity.noContent().build();
    }

    private void limit(String action, HttpServletRequest request, String subject, int addressLimit, int subjectLimit) {
        limits.check(action, request.getRemoteAddr(), subject, addressLimit, subjectLimit);
    }

    private ResponseEntity<Access> issued(Issued issued) {
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie(issued.refreshToken(),
                Duration.between(Instant.now(), issued.expiresAt()).toSeconds()).toString()).body(issued.access());
    }

    private ResponseEntity<Void> clearSession() {
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", 0).toString()).build();
    }

    private ResponseCookie cookie(String value, long age) {
        return ResponseCookie.from(REFRESH_COOKIE, value).path("/api/v1/auth").httpOnly(true)
                .sameSite("Strict").secure(settings.secureCookies()).maxAge(Math.max(age, 0)).build();
    }

    private static ResponseEntity<Message> accepted(String message) {
        return ResponseEntity.accepted().body(new Message(message));
    }
}
