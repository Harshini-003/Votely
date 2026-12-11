package com.votely.auth;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
@Profile("!preview")
class RateLimits {
    private static final Duration WINDOW = Duration.ofMinutes(15);
    private static final int MAX_KEYS = 20_000;
    private final Map<String, Counter> counters = new HashMap<>();
    private Instant nextSweep = Instant.EPOCH;

    synchronized void check(String action, String address, String subject, int addressLimit, int subjectLimit) {
        Instant now = Instant.now();
        if (!now.isBefore(nextSweep)) {
            counters.values().removeIf(counter -> !counter.end.isAfter(now));
            nextSweep = now.plusSeconds(60);
        }
        consume(action + ":ip:" + address, addressLimit, now);
        if (subject != null) consume(action + ":subject:" + TokenValues.hash(subject), subjectLimit, now);
    }

    private void consume(String key, int limit, Instant now) {
        Counter counter = counters.get(key);
        if (counter == null || !counter.end.isAfter(now)) {
            if (counter == null && counters.size() >= MAX_KEYS) throw limited();
            counter = new Counter(now.plus(WINDOW));
            counters.put(key, counter);
        }
        if (counter.requests >= limit) throw limited();
        counter.requests++;
    }

    private static AuthFailure limited() {
        return new AuthFailure(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", "Too many requests. Try again later.");
    }

    private static final class Counter {
        private final Instant end;
        private int requests;
        private Counter(Instant end) { this.end = end; }
    }
}
