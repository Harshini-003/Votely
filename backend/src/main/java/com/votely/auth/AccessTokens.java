package com.votely.auth;

import java.time.Instant;
import org.springframework.context.annotation.Profile;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Component;

@Component
@Profile("!preview")
class AccessTokens {
    private final AuthSettings settings;
    private final JwtEncoder encoder;

    AccessTokens(AuthSettings settings, JwtEncoder encoder) {
        this.settings = settings;
        this.encoder = encoder;
    }

    String issue(String accountId, String familyId, Instant now) {
        var claims = JwtClaimsSet.builder()
                .issuer(settings.issuer()).audience(java.util.List.of(settings.audience()))
                .subject(accountId).claim("sid", familyId)
                .issuedAt(now).expiresAt(now.plus(settings.accessTtl())).build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    }
}
