package com.aitutor.ws;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import java.net.URI;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.TestPropertySource;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestPropertySource(properties = "tutor.ws.allowed-origins=https://tutor.ai-eos.it,http://localhost:4200")
class WebSocketOriginTest {

    @LocalServerPort
    private int port;

    @Test
    void allowsConfiguredOrigins() throws Exception {
        assertTrue(handshake("https://tutor.ai-eos.it"));
        assertTrue(handshake("http://localhost:4200"));
    }

    @Test
    void rejectsUnknownOrigins() throws Exception {
        try {
            handshake("https://evil.example");
            fail("handshake from an unknown Origin should be rejected");
        } catch (Exception expected) {
            assertTrue(expected.getMessage() != null || expected.getCause() != null);
        }
    }

    private boolean handshake(String origin) throws Exception {
        CountDownLatch opened = new CountDownLatch(1);
        AtomicBoolean connected = new AtomicBoolean(false);
        WebSocketHttpHeaders headers = new WebSocketHttpHeaders();
        headers.setOrigin(origin);
        WebSocketSession session = new StandardWebSocketClient()
                .execute(
                        new TextWebSocketHandler() {
                            @Override
                            public void afterConnectionEstablished(WebSocketSession session) {
                                connected.set(true);
                                opened.countDown();
                            }
                        },
                        headers,
                        URI.create("ws://127.0.0.1:" + port + "/ws/lesson"))
                .get(5, TimeUnit.SECONDS);
        assertTrue(opened.await(5, TimeUnit.SECONDS));
        session.close();
        return connected.get();
    }
}
