package com.votely.auth;

import org.springframework.http.HttpStatus;

public class AuthFailure extends RuntimeException {
    private final HttpStatus status;
    private final String code;

    AuthFailure(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public HttpStatus status() { return status; }
    public String code() { return code; }

    static AuthFailure credentials() {
        return new AuthFailure(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "The email address or password is incorrect.");
    }

    static AuthFailure session() {
        return new AuthFailure(HttpStatus.UNAUTHORIZED, "SESSION_EXPIRED", "Sign in again to continue.");
    }

    static AuthFailure challenge() {
        return new AuthFailure(HttpStatus.BAD_REQUEST, "INVALID_OR_EXPIRED_TOKEN", "This link is invalid or expired. Request a new link.");
    }

    static AuthFailure validation(String message) {
        return new AuthFailure(HttpStatus.BAD_REQUEST, "INVALID_INPUT", message);
    }
}
