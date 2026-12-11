package com.votely.auth;

import static com.votely.auth.AuthDtos.*;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@org.springframework.context.annotation.Profile("!preview")
@Transactional(isolation = Isolation.READ_COMMITTED)
class AuthService {
    private final Accounts accounts;
    private final Roles roles;
    private final RefreshTokens refreshTokens;
    private final VerificationTokens verificationTokens;
    private final ResetTokens resetTokens;
    private final Audits audits;
    private final AuthMailer mailer;
    private final PasswordEncoder passwords;
    private final AuthenticationManager authentication;
    private final AccessTokens accessTokens;
    private final AuthSettings settings;

    AuthService(Accounts accounts, Roles roles, RefreshTokens refreshTokens, VerificationTokens verificationTokens,
                ResetTokens resetTokens, Audits audits, AuthMailer mailer, PasswordEncoder passwords,
                AuthenticationManager authentication, AccessTokens accessTokens, AuthSettings settings) {
        this.accounts = accounts;
        this.roles = roles;
        this.refreshTokens = refreshTokens;
        this.verificationTokens = verificationTokens;
        this.resetTokens = resetTokens;
        this.audits = audits;
        this.mailer = mailer;
        this.passwords = passwords;
        this.authentication = authentication;
        this.accessTokens = accessTokens;
        this.settings = settings;
    }

    void register(Register request) {
        checkPassword(request.password(), request.confirmPassword());
        if (!request.acceptTerms()) throw AuthFailure.validation("Accept the terms and privacy policy to continue.");
        String email = normalizedEmail(request.email());
        String hash = passwords.encode(request.password());
        if (accounts.findByEmail(email).isPresent()) return;
        Instant now = Instant.now();
        var account = new Account();
        account.id = uuid();
        account.name = request.name().strip();
        account.email = email;
        account.passwordHash = hash;
        account.status = "ACTIVE";
        account.theme = "SYSTEM";
        account.createdAt = now;
        account.updatedAt = now;
        account.termsAcceptedAt = now;
        account.roles.add(roles.getReferenceById("VOTER"));
        account = accounts.saveAndFlush(account);
        issueVerification(account, now);
        audit(account, "REGISTERED", now);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, noRollbackFor = AuthFailure.class)
    Issued login(Login request) {
        String email = normalizedEmail(request.email());
        Instant now = Instant.now();
        var account = accounts.lockByEmail(email).orElse(null);
        try {
            if (!bcryptCompatible(request.password())) throw AuthFailure.credentials();
            authentication.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(email, request.password()));
        } catch (AuthenticationException | AuthFailure error) {
            audit(null, "LOGIN_REJECTED", now);
            throw AuthFailure.credentials();
        }
        if (account == null || !"ACTIVE".equals(account.status)) {
            audit(account, "LOGIN_REJECTED", now);
            throw AuthFailure.credentials();
        }
        if (!account.emailVerified) {
            audit(account, "LOGIN_UNVERIFIED", now);
            throw new AuthFailure(HttpStatus.FORBIDDEN, "EMAIL_NOT_VERIFIED", "Verify your email address before signing in.");
        }
        audit(account, "LOGIN", now);
        return issueSession(account, uuid(), now, now.plus(settings.refreshTtl()));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, noRollbackFor = AuthFailure.class)
    Issued refresh(String token) {
        if (!TokenValues.valid(token)) throw AuthFailure.session();
        String hash = TokenValues.hash(token);
        String id = refreshTokens.ownerId(hash).orElseThrow(AuthFailure::session);
        var account = locked(id);
        var current = refreshTokens.findById(hash).orElseThrow(AuthFailure::session);
        Instant now = Instant.now();
        if ("ROTATED".equals(current.revocationReason) && current.expiresAt.isAfter(now)) {
            refreshTokens.revoke(account.id, current.familyId, now, "REUSE");
            audit(account, "REFRESH_REUSE", now);
            throw AuthFailure.session();
        }
        if (!account.canSignIn() || !current.active(now)) throw AuthFailure.session();
        current.revokedAt = now;
        current.revocationReason = "ROTATED";
        return issueSession(account, current.familyId, now, current.expiresAt);
    }

    void logout(String token) {
        if (!TokenValues.valid(token)) return;
        String hash = TokenValues.hash(token);
        refreshTokens.ownerId(hash).ifPresent(id -> {
            var account = locked(id);
            refreshTokens.findById(hash).ifPresent(session -> {
                Instant now = Instant.now();
                refreshTokens.revoke(id, session.familyId, now, "SIGN_OUT");
                audit(account, "LOGOUT", now);
            });
        });
    }

    void verify(String rawToken) {
        if (!TokenValues.valid(rawToken)) throw AuthFailure.challenge();
        String hash = TokenValues.hash(rawToken);
        String id = verificationTokens.ownerId(hash).orElseThrow(AuthFailure::challenge);
        var account = locked(id);
        var token = verificationTokens.findById(hash).orElseThrow(AuthFailure::challenge);
        Instant now = Instant.now();
        requireFresh(token, now);
        verificationTokens.consumeAll(id, now);
        account.emailVerified = true;
        account.updatedAt = now;
        audit(account, "EMAIL_VERIFIED", now);
    }

    void resend(String email) {
        accounts.lockByEmail(normalizedEmail(email)).ifPresent(account -> {
            if (!account.emailVerified && "ACTIVE".equals(account.status)) {
                issueVerification(account, Instant.now());
            }
        });
    }

    void forgot(String email) {
        accounts.lockByEmail(normalizedEmail(email)).ifPresent(account -> {
            if (account.canSignIn()) {
                Instant now = Instant.now();
                resetTokens.consumeAll(account.id, now);
                String raw = TokenValues.newToken();
                resetTokens.save(challenge(new ResetToken(), account, raw, now, now.plus(settings.resetTtl())));
                mailer.schedule(account.email, "Reset your Votely password", "reset-password", raw);
                audit(account, "RESET_REQUESTED", now);
            }
        });
    }

    void reset(ResetPassword request) {
        checkPassword(request.password(), request.confirmPassword());
        if (!TokenValues.valid(request.token())) throw AuthFailure.challenge();
        String hash = TokenValues.hash(request.token());
        String id = resetTokens.ownerId(hash).orElseThrow(AuthFailure::challenge);
        var account = locked(id);
        var token = resetTokens.findById(hash).orElseThrow(AuthFailure::challenge);
        Instant now = Instant.now();
        requireFresh(token, now);
        if (!account.canSignIn()) throw AuthFailure.challenge();
        replacePassword(account, request.password(), now, "PASSWORD_RESET");
    }

    @Transactional(readOnly = true)
    Profile profileFor(String id) {
        return profile(accounts.findById(id).orElseThrow(AuthFailure::session));
    }

    Profile updateProfile(String id, ProfileUpdate request) {
        var account = locked(id);
        account.name = request.name().strip();
        account.theme = request.theme();
        account.updatedAt = Instant.now();
        audit(account, "PROFILE_UPDATED", account.updatedAt);
        return profile(account);
    }

    void changePassword(String id, ChangePassword request) {
        checkPassword(request.password(), request.confirmPassword());
        var account = locked(id);
        if (!bcryptCompatible(request.currentPassword()) || !passwords.matches(request.currentPassword(), account.passwordHash)) {
            throw new AuthFailure(HttpStatus.BAD_REQUEST, "INCORRECT_PASSWORD", "The current password is incorrect.");
        }
        replacePassword(account, request.password(), Instant.now(), "PASSWORD_CHANGED");
    }

    @Transactional(readOnly = true)
    List<Session> sessions(String id, String currentFamily) {
        return refreshTokens.findByAccountIdAndRevokedAtIsNullAndExpiresAtAfter(id, Instant.now()).stream()
                .map(token -> new Session(token.familyId, token.createdAt, token.expiresAt, token.familyId.equals(currentFamily)))
                .toList();
    }

    void signOutOthers(String id, String currentFamily) {
        var account = locked(id);
        Instant now = Instant.now();
        refreshTokens.revokeOthers(id, currentFamily, now);
        audit(account, "OTHER_SESSIONS_REVOKED", now);
    }

    void grantCreator(String actorId, String targetId) {
        var target = accounts.lock(targetId)
                .orElseThrow(() -> new AuthFailure(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND", "Account not found."));
        if (!target.canSignIn()) throw AuthFailure.validation("Choose an active account with a verified email address.");
        if (target.roles.stream().noneMatch(role -> role.name.equals("CREATOR"))) {
            target.roles.add(roles.getReferenceById("CREATOR"));
            target.updatedAt = Instant.now();
            audit(target, "CREATOR_GRANTED", target.updatedAt);
            audit(accounts.getReferenceById(actorId), "CREATOR_ASSIGNED", target.updatedAt);
        }
    }

    private void replacePassword(Account account, String password, Instant now, String event) {
        account.passwordHash = passwords.encode(password);
        account.updatedAt = now;
        resetTokens.consumeAll(account.id, now);
        refreshTokens.revoke(account.id, null, now, "PASSWORD");
        audit(account, event, now);
    }

    private Issued issueSession(Account account, String family, Instant now, Instant expires) {
        String raw = TokenValues.newToken();
        var refresh = new RefreshToken();
        refresh.tokenHash = TokenValues.hash(raw);
        refresh.account = account;
        refresh.familyId = family;
        refresh.createdAt = now;
        refresh.expiresAt = expires;
        refreshTokens.save(refresh);
        String jwt = accessTokens.issue(account.id, family, now);
        return new Issued(new Access(jwt, settings.accessTtl().toSeconds(), profile(account)), raw, expires);
    }

    private void issueVerification(Account account, Instant now) {
        verificationTokens.consumeAll(account.id, now);
        String raw = TokenValues.newToken();
        verificationTokens.save(challenge(new VerificationToken(), account, raw, now, now.plus(settings.verificationTtl())));
        mailer.schedule(account.email, "Verify your Votely email", "verify-email", raw);
    }

    private static <T extends Challenge> T challenge(T token, Account account, String raw, Instant now, Instant expires) {
        token.tokenHash = TokenValues.hash(raw);
        token.account = account;
        token.createdAt = now;
        token.expiresAt = expires;
        return token;
    }

    private static void requireFresh(Challenge token, Instant now) {
        if (token.consumedAt != null || !token.expiresAt.isAfter(now)) throw AuthFailure.challenge();
    }

    private Account locked(String id) {
        return accounts.lock(id).orElseThrow(AuthFailure::session);
    }

    private static Profile profile(Account account) {
        return new Profile(account.id, account.name, account.email, account.emailVerified,
                account.roles.stream().map(role -> role.name).sorted().toList(), account.theme, account.createdAt);
    }

    private void audit(Account account, String action, Instant now) {
        var log = new AuthAudit();
        log.id = uuid();
        log.account = account;
        log.action = action;
        log.createdAt = now;
        audits.save(log);
    }

    static String normalizedEmail(String email) {
        String result = email.strip().toLowerCase(Locale.ROOT);
        if (result.length() > 254) throw AuthFailure.validation("Enter a valid email address.");
        return result;
    }

    private static boolean bcryptCompatible(String value) {
        return value.indexOf(0) == -1 && value.getBytes(StandardCharsets.UTF_8).length <= 72;
    }

    private static void checkPassword(String value, String confirmation) {
        if (value.codePointCount(0, value.length()) < 12 || !bcryptCompatible(value)) {
            throw AuthFailure.validation("Use at least 12 characters and at most 72 UTF-8 bytes for your password.");
        }
        if (!value.equals(confirmation)) throw AuthFailure.validation("Passwords must match.");
    }

    private static String uuid() {
        return UUID.randomUUID().toString();
    }
}
