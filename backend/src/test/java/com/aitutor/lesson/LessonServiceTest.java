package com.aitutor.lesson;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import com.aitutor.llm.LlmProvider;
import com.aitutor.llm.MockLlmProvider;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

class LessonServiceTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void mockLessonStreamsValidatedEventsThenDone() throws Exception {
        RecordingSocket socket = RecordingSocket.open("s1");
        LessonService service = new LessonService(new MockLlmProvider(mapper), new SessionStore(), mapper);

        service.start(socket.session, "Spring Boot and Angular");
        socket.awaitTerminal(5);

        List<String> types = socket.messageTypes();
        assertEquals("session", types.getFirst());
        assertEquals("done", types.getLast());
        assertTrue(socket.eventCount() >= 8);
        assertTrue(
                socket.eventTypes()
                        .containsAll(List.of("say", "board_write", "editor_type", "highlight", "run", "ask_user")));
        assertTrue(socket.files().contains("backend/src/main/java/com/example/demo/GreetingController.java"));
        assertTrue(socket.files().contains("frontend/src/app/greeting.service.ts"));
        assertTrue(socket.files().contains("examples/two_sum.py"));
    }

    @Test
    void interruptStopsTheProviderBeforeDone() throws Exception {
        CountDownLatch started = new CountDownLatch(1);
        CountDownLatch cancelled = new CountDownLatch(1);
        LlmProvider blocking = (topic, cancel, chunks) -> {
            chunks.accept("[{\"id\":\"a\",\"type\":\"say\",\"text\":\"Hello\"}");
            started.countDown();
            while (!cancel.get()) {
                Thread.sleep(10);
            }
            cancelled.countDown();
        };
        RecordingSocket socket = RecordingSocket.open("s2");
        LessonService service = new LessonService(blocking, new SessionStore(), mapper);

        service.start(socket.session, "binary search");
        assertTrue(started.await(5, TimeUnit.SECONDS));
        service.interrupt(socket.session.getId());
        assertTrue(cancelled.await(5, TimeUnit.SECONDS));
        Thread.sleep(50);
        assertTrue(socket.messageTypes().stream().noneMatch("done"::equals));
    }

    @Test
    void emptyTopicDoesNotStartASession() throws Exception {
        RecordingSocket socket = RecordingSocket.open("s3");
        LessonService service = new LessonService(new MockLlmProvider(mapper), new SessionStore(), mapper);
        service.start(socket.session, "  ");
        assertEquals(List.of("error"), socket.messageTypes());
    }

    private static final class RecordingSocket {
        private final List<String> payloads = new CopyOnWriteArrayList<>();
        private final CountDownLatch terminal = new CountDownLatch(1);
        private final WebSocketSession session;
        private final ObjectMapper mapper = new ObjectMapper();

        private RecordingSocket(String id) throws Exception {
            session = mock(WebSocketSession.class);
            when(session.getId()).thenReturn(id);
            when(session.isOpen()).thenReturn(true);
            doAnswer(invocation -> {
                String payload = invocation.getArgument(0, TextMessage.class).getPayload();
                payloads.add(payload);
                JsonNode type = mapper.readTree(payload).path("type");
                if ("done".equals(type.asText()) || "error".equals(type.asText())) {
                    terminal.countDown();
                }
                return null;
            })
                    .when(session)
                    .sendMessage(any());
        }

        static RecordingSocket open(String id) throws Exception {
            return new RecordingSocket(id);
        }

        void awaitTerminal(int seconds) throws InterruptedException {
            assertTrue(terminal.await(seconds, TimeUnit.SECONDS));
        }

        List<String> messageTypes() throws Exception {
            List<String> types = new ArrayList<>();
            for (String payload : payloads) {
                types.add(mapper.readTree(payload).path("type").asText());
            }
            return types;
        }

        int eventCount() throws Exception {
            return eventNodes().size();
        }

        List<String> eventTypes() throws Exception {
            return eventNodes().stream().map(node -> node.path("type").asText()).toList();
        }

        List<String> files() throws Exception {
            List<String> files = new ArrayList<>();
            for (JsonNode node : eventNodes()) {
                if (node.hasNonNull("file")) {
                    files.add(node.path("file").asText());
                }
            }
            return files;
        }

        private List<JsonNode> eventNodes() throws Exception {
            List<JsonNode> events = new ArrayList<>();
            for (String payload : payloads) {
                JsonNode node = mapper.readTree(payload);
                if ("event".equals(node.path("type").asText())) {
                    events.add(node.path("event"));
                }
            }
            return events;
        }
    }
}
