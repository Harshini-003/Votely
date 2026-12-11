package com.votely.live;

import org.springframework.security.oauth2.jwt.Jwt;

public interface ResultAccess {
    String resourceType();
    void checkResultAccess(String id, Jwt jwt);
}
