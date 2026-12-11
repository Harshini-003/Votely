package com.votely.live;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.votely.auth.AuthSettings;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.socket.*;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@Configuration
@EnableWebSocket
@Profile("!preview")
class LiveResultsConfiguration implements WebSocketConfigurer {
    private final ResultSocket socket;
    private final AuthSettings settings;

    LiveResultsConfiguration(JwtDecoder decoder, List<ResultAccess> access, ObjectMapper mapper, AuthSettings settings) {
        this.socket = new ResultSocket(decoder, access, mapper);
        this.settings = settings;
    }

    @Bean
    ResultSocket resultSocket() { return socket; }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        var uri = settings.frontendUrl();
        registry.addHandler(socket, "/ws/results").setAllowedOrigins(uri.getScheme() + "://" + uri.getRawAuthority());
    }
}

class ResultSocket extends TextWebSocketHandler {
    private static final int MAX_CONNECTIONS = 100;
    private static final CloseStatus DENIED = CloseStatus.POLICY_VIOLATION.withReason("Subscription unavailable");
    private static final TextMessage REFRESH = new TextMessage("refresh");
    private final Map<String, Connection> connections = new ConcurrentHashMap<>();
    private final JwtDecoder decoder;
    private final Map<String, ResultAccess> policies;
    private final ObjectMapper mapper;

    record Subscription(String type, String id, String token) {}
    static final class Connection {
        final WebSocketSession session;
        final Instant created = Instant.now();
        private Subscription subscription;
        Connection(WebSocketSession session) { this.session = session; }
    }

    ResultSocket(JwtDecoder decoder, List<ResultAccess> access, ObjectMapper mapper) {
        this.decoder = decoder;
        this.policies = access.stream().collect(java.util.stream.Collectors.toUnmodifiableMap(ResultAccess::resourceType, p -> p));
        this.mapper = mapper;
    }

    @Override
    public synchronized void afterConnectionEstablished(WebSocketSession session) throws IOException {
        if (connections.size() >= MAX_CONNECTIONS) {
            session.close(CloseStatus.SERVICE_OVERLOAD);
            return;
        }
        session.setTextMessageSizeLimit(4096);
        connections.put(session.getId(), new Connection(session));
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        var connection = connections.get(session.getId());
        if (connection == null) return;
        synchronized (connection) {
            if (connection.subscription != null) {
                close(connection);
                return;
            }
            try {
                var request = mapper.readValue(message.getPayload(), Subscription.class);
                check(request);
                connection.subscription = request;
                session.sendMessage(REFRESH);
            } catch (RuntimeException | IOException error) {
                close(connection);
            }
        }
    }

    private void check(Subscription request) {
        if (request == null || request.type() == null || request.id() == null || request.token() == null ||
            !request.id().matches("[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}")) {
            throw new IllegalArgumentException("Invalid subscription");
        }
        var policy = policies.get(request.type());
        if (policy == null) throw new IllegalArgumentException("Unsupported resource");
        var jwt = decoder.decode(request.token());
        if (jwt.getExpiresAt() == null || !Instant.now().isBefore(jwt.getExpiresAt())) {
            throw new IllegalArgumentException("Expired subscription");
        }
        policy.checkResultAccess(request.id(), jwt);
    }

    @TransactionalEventListener(fallbackExecution = true)
    public void changed(ResultsChanged event) {
        connections.values().forEach(connection -> {
            synchronized (connection) {
                var sub = connection.subscription;
                if (sub != null && sub.type().equals(event.type()) && sub.id().equals(event.id())) {
                    refresh(connection);
                }
            }
        });
    }

    @Scheduled(fixedDelay = 15000)
    public void expire() {
        connections.values().forEach(connection -> {
            synchronized (connection) {
                if (connection.subscription == null) {
                    if (connection.created.plusSeconds(10).isBefore(Instant.now())) close(connection);
                } else {
                    try { check(connection.subscription); }
                    catch (RuntimeException error) { close(connection); }
                }
            }
        });
    }

    private void refresh(Connection connection) {
        try {
            check(connection.subscription);
            connection.session.sendMessage(REFRESH);
        } catch (IOException | RuntimeException error) {
            close(connection);
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        connections.remove(session.getId());
    }

    private void close(Connection connection) {
        connections.remove(connection.session.getId());
        try { connection.session.close(DENIED); }
        catch (IOException ignored) { }
    }
}
