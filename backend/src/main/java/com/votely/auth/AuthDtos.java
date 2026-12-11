package com.votely.auth;

import java.time.Instant;
import java.util.List;
import jakarta.validation.constraints.*;

final class AuthDtos {
    private AuthDtos() {}

    record Register(@NotBlank @Size(max = 120) String name,
                    @NotBlank @Email @Size(max = 254) String email,
                    @NotBlank @Size(max = 72) String password,
                    @NotBlank @Size(max = 72) String confirmPassword,
                    @AssertTrue boolean acceptTerms) {}

    record Login(@NotBlank @Email @Size(max = 254) String email,
                 @NotBlank @Size(max = 72) String password) {}

    record EmailRequest(@NotBlank @Email @Size(max = 254) String email) {}

    record TokenRequest(@NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{43}") String token) {}

    record ResetPassword(@NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{43}") String token,
                         @NotBlank @Size(max = 72) String password,
                         @NotBlank @Size(max = 72) String confirmPassword) {}

    record ProfileUpdate(@NotBlank @Size(max = 120) String name,
                         @NotBlank @Pattern(regexp = "SYSTEM|LIGHT|DARK") String theme) {}

    record ChangePassword(@NotBlank @Size(max = 72) String currentPassword,
                          @NotBlank @Size(max = 72) String password,
                          @NotBlank @Size(max = 72) String confirmPassword) {}

    record Profile(String id, String name, String email, boolean emailVerified,
                   List<String> roles, String theme, Instant createdAt) {}
    record Session(String id, Instant lastRefreshedAt, Instant expiresAt, boolean current) {}
    record Access(String accessToken, long expiresIn, Profile user) {}
    record Issued(Access access, String refreshToken, Instant expiresAt) {}
    record Message(String message) {}
}
