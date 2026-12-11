package com.votely.auth;

import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("votely.auth")
public record AuthSettings(
        String signingKey, String issuer, String audience,
        Duration accessTtl, Duration refreshTtl, Duration verificationTtl, Duration resetTtl,
        int bcryptStrength, boolean secureCookies, URI frontendUrl, String mailFrom,
        boolean devMail, String devMailDirectory) {
}
