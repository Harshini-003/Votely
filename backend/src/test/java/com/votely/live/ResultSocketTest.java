package com.votely.live;

import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

class ResultSocketTest {
    private static final String ID = "e438c48c-ed9f-497c-92aa-d9331d09f5a2";
    private final JwtDecoder decoder = mock(JwtDecoder.class);
    private final ResultAccess access = mock(ResultAccess.class);
    private final WebSocketSession session = mock(WebSocketSession.class);

    private ResultSocket socket() throws Exception {
        when(access.resourceType()).thenReturn("poll");
        when(session.getId()).thenReturn("socket-test");
        when(decoder.decode("synthetic")).thenReturn(Jwt.withTokenValue("synthetic")
            .header("alg", "HS256").subject("fixture-user")
            .expiresAt(Instant.now().plusSeconds(60)).build());
        var socket = new ResultSocket(decoder, List.of(access), new ObjectMapper());
        socket.afterConnectionEstablished(session);
        return socket;
    }

    private TextMessage request() throws Exception {
        return new TextMessage(new ObjectMapper().writeValueAsString(
            new ResultSocket.Subscription("poll", ID, "synthetic")));
    }

    @Test
    void hiddenResultsCannotSubscribe() throws Exception {
        var socket = socket();
        doThrow(new ResponseStatusException(HttpStatus.FORBIDDEN))
            .when(access).checkResultAccess(eq(ID), any());
        socket.handleTextMessage(session, request());
        verify(session).close(any(CloseStatus.class));
        verify(session, never()).sendMessage(any());
    }

    @Test
    void onlyMatchingChangesNotifyAndAccessIsCheckedAgain() throws Exception {
        var socket = socket();
        socket.handleTextMessage(session, request());
        socket.changed(new ResultsChanged("election", ID));
        verify(session, times(1)).sendMessage(new TextMessage("refresh"));
        socket.changed(new ResultsChanged("poll", ID));
        verify(session, times(2)).sendMessage(new TextMessage("refresh"));
        doThrow(new ResponseStatusException(HttpStatus.FORBIDDEN))
            .when(access).checkResultAccess(eq(ID), any());
        socket.changed(new ResultsChanged("poll", ID));
        verify(session, times(2)).sendMessage(new TextMessage("refresh"));
        verify(session).close(any(CloseStatus.class));
    }
}
