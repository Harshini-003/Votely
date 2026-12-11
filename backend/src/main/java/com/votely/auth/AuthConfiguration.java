package com.votely.auth;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import javax.crypto.spec.SecretKeySpec;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.votely.security.SecurityConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.*;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.*;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.*;
import org.springframework.web.cors.*;

@Configuration
@Profile("!preview")
@EnableConfigurationProperties(AuthSettings.class)
class AuthConfiguration {
    @Bean
    PasswordEncoder passwordEncoder(AuthSettings settings) {
        if (settings.bcryptStrength() < 10 || settings.bcryptStrength() > 15) {
            throw new IllegalStateException("BCrypt strength must be between 10 and 15");
        }
        return new BCryptPasswordEncoder(settings.bcryptStrength());
    }

    @Bean
    AuthenticationManager authenticationManager(Accounts accounts, PasswordEncoder passwordEncoder) {
        UserDetailsService load = email -> accounts.findByEmail(email)
                .map(account -> User.withUsername(account.email).password(account.passwordHash).roles("VOTER").build())
                .orElseThrow(() -> new UsernameNotFoundException("Account not found"));
        var provider = new DaoAuthenticationProvider(load);
        provider.setPasswordEncoder(passwordEncoder);
        return new ProviderManager(provider);
    }

    @Bean
    SecretKeySpec jwtKey(AuthSettings settings, Environment environment) {
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(settings.signingKey());
        } catch (IllegalArgumentException | NullPointerException error) {
            throw new IllegalStateException("Set JWT_SIGNING_KEY to a Base64 encoded random key");
        }
        if (bytes.length < 32) throw new IllegalStateException("JWT_SIGNING_KEY must contain at least 32 random bytes");
        boolean development = environment.acceptsProfiles(Profiles.of("dev"));
        var frontend = settings.frontendUrl();
        if (frontend.getHost() == null || frontend.getUserInfo() != null || frontend.getQuery() != null
                || frontend.getFragment() != null || (frontend.getPath() != null && !frontend.getPath().isEmpty() && !frontend.getPath().equals("/"))
                || !("https".equals(frontend.getScheme()) || development && "http".equals(frontend.getScheme()))) {
            throw new IllegalStateException("FRONTEND_URL must be a valid HTTPS origin outside the dev profile");
        }
        if (!development && (!settings.secureCookies() || settings.devMail())) {
            throw new IllegalStateException("Secure cookies are required and the local mail outbox is dev-only");
        }
        if (settings.accessTtl().toSeconds() < 1 || settings.accessTtl().compareTo(Duration.ofMinutes(15)) > 0
                || settings.refreshTtl().compareTo(settings.accessTtl()) <= 0
                || settings.refreshTtl().compareTo(Duration.ofDays(90)) > 0
                || settings.verificationTtl().toSeconds() < 1 || settings.resetTtl().toSeconds() < 1
                || settings.issuer().isBlank() || settings.audience().isBlank()) {
            throw new IllegalStateException("Invalid authentication issuer, audience or token lifetime");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKeySpec key) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(key));
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKeySpec key, AuthSettings settings, RefreshTokens refreshTokens) {
        var decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        OAuth2TokenValidator<Jwt> sessionValidator = jwt -> {
            String family = jwt.getClaimAsString("sid");
            if (jwt.getExpiresAt() == null || jwt.getIssuedAt() == null || jwt.getSubject() == null || family == null
                    || jwt.getAudience() == null || !jwt.getAudience().contains(settings.audience())
                    || !refreshTokens.existsByAccountIdAndFamilyIdAndRevokedAtIsNullAndExpiresAtAfterAndAccountStatusAndAccountEmailVerifiedTrue(
                            jwt.getSubject(), family, Instant.now(), "ACTIVE")) {
                return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token"));
            }
            return OAuth2TokenValidatorResult.success();
        };
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                new JwtTimestampValidator(Duration.ZERO), new JwtIssuerValidator(settings.issuer()), sessionValidator));
        return decoder;
    }

    @Bean
    CorsConfigurationSource authCors(AuthSettings settings) {
        var cors = new CorsConfiguration();
        cors.setAllowedOrigins(List.of(origin(settings.frontendUrl())));
        cors.setAllowedMethods(List.of("GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-CSRF-TOKEN", "Idempotency-Key"));
        cors.setAllowCredentials(true);
        cors.setMaxAge(600L);
        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/v1/**", cors);
        return source;
    }

    @Bean
    SecurityFilterChain authenticatedApi(HttpSecurity http, AuthSettings settings, AuthService auth,
                                         CorsConfigurationSource authCors) throws Exception {
        var cookies = new CookieCsrfTokenRepository();
        cookies.setHeaderName("X-CSRF-TOKEN");
        cookies.setCookieCustomizer(builder -> builder.path("/api/v1/auth").httpOnly(true)
                .sameSite("Strict").secure(settings.secureCookies()));
        var tokenHandler = new CsrfTokenRequestAttributeHandler();
        tokenHandler.setCsrfRequestAttributeName("_csrf");
        String origin = origin(settings.frontendUrl());

        SecurityConfiguration.defaults(http);
        return http.cors(cors -> cors.configurationSource(authCors))
                .csrf(csrf -> csrf.csrfTokenRepository(cookies).csrfTokenRequestHandler(tokenHandler)
                        .requireCsrfProtectionMatcher(request -> request.getRequestURI().startsWith(request.getContextPath() + "/api/v1/auth/")
                                && CsrfFilter.DEFAULT_CSRF_MATCHER.matches(request)))
                .addFilterBefore((request, response, chain) -> {
                    var incoming = (jakarta.servlet.http.HttpServletRequest) request;
                    String caller = incoming.getHeader("Origin");
                    boolean cookieEndpoint = incoming.getRequestURI().startsWith(incoming.getContextPath() + "/api/v1/auth/");
                    if (cookieEndpoint && ("cross-site".equals(incoming.getHeader("Sec-Fetch-Site"))
                            || caller != null && !origin.equals(caller))) {
                        SecurityConfiguration.writeProblem((jakarta.servlet.http.HttpServletResponse) response, HttpStatus.FORBIDDEN);
                        return;
                    }
                    chain.doFilter(request, response);
                }, CsrfFilter.class)
                .authorizeHttpRequests(access -> access
                        .requestMatchers(HttpMethod.GET, "/api/v1/health", "/actuator/health", "/api/v1/auth/csrf", "/ws/results").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/register", "/api/v1/auth/login",
                                "/api/v1/auth/refresh", "/api/v1/auth/logout", "/api/v1/auth/verify-email",
                                "/api/v1/auth/resend-verification", "/api/v1/auth/forgot-password", "/api/v1/auth/reset-password").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/categories", "/api/v1/polls", "/api/v1/polls/*", "/api/v1/polls/*/images/*").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/polls/*/votes").hasAnyRole("VOTER", "CREATOR", "ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/v1/polls/*/voting-status", "/api/v1/polls/*/results").hasAnyRole("VOTER", "CREATOR", "ADMIN")
                        .requestMatchers("/api/v1/polls", "/api/v1/polls/**", "/api/v1/users/me/polls").hasRole("CREATOR")
                        .requestMatchers(HttpMethod.GET, "/api/v1/elections", "/api/v1/elections/*", "/api/v1/elections/*/positions", "/api/v1/elections/*/candidates", "/api/v1/elections/*/candidates/*", "/api/v1/elections/*/results", "/api/v1/elections/*/cover", "/api/v1/elections/*/candidates/*/photo").permitAll()
                        .requestMatchers("/api/v1/elections/*/nominations", "/api/v1/elections/*/nominations/*", "/api/v1/elections/*/nominations/*/withdraw", "/api/v1/elections/*/nominations/*/photo", "/api/v1/elections/*/ballot", "/api/v1/elections/*/ballots", "/api/v1/elections/*/voting-status").hasAnyRole("VOTER", "CREATOR", "ADMIN")
                        .requestMatchers("/api/v1/elections", "/api/v1/elections/**", "/api/v1/users/me/elections").hasRole("CREATOR")
                        .requestMatchers("/api/v1/users/me", "/api/v1/users/me/**").hasAnyRole("VOTER", "CREATOR", "ADMIN")
                        .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/assistant/poll-draft").hasRole("CREATOR")
                        .anyRequest().denyAll())
                .oauth2ResourceServer(oauth -> oauth
                        .authenticationEntryPoint((request, response, error) -> SecurityConfiguration.writeProblem(response, HttpStatus.UNAUTHORIZED))
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(token -> new JwtAuthenticationToken(token,
                                auth.profileFor(token.getSubject()).roles().stream()
                                        .map(role -> new SimpleGrantedAuthority("ROLE_" + role)).toList()))))
                .build();
    }

    private static String origin(URI uri) {
        return uri.getScheme() + "://" + uri.getRawAuthority();
    }
}
