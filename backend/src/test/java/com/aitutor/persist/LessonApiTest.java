package com.aitutor.persist;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import com.aitutor.event.TutorEvent;
import com.aitutor.lesson.LessonService;
import com.aitutor.lesson.LessonSnapshot;
import com.aitutor.lesson.SessionState;
import com.aitutor.persist.LessonDtos.LessonDetail;
import com.aitutor.persist.LessonDtos.LessonSummary;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class LessonApiTest {

    @Autowired
    private LessonStore store;

    @Autowired
    private AsyncLessonRecorder recorder;

    @Autowired
    private LessonService lessons;

    @Autowired
    private TestRestTemplate http;

    @Autowired
    private ObjectMapper mapper;

    @Test
    void restListsDetailsAndDeletesALesson() {
        UUID id = UUID.randomUUID();
        store.create(id, "binary search");
        store.appendEvent(
                id,
                1,
                new TutorEvent("s1", "say", null, "Hello", null, null, null, null, null, null, null));
        store.appendEvent(
                id,
                2,
                new TutorEvent(
                        "e1",
                        "editor_type",
                        true,
                        null,
                        null,
                        null,
                        "python",
                        "print(1)",
                        "auto",
                        null,
                        "main.py"));
        store.addProgress(
                id,
                "review",
                LessonSnapshot.from(mapper.createObjectNode()
                        .put("type", "review")
                        .put("reason", "check")
                        .set(
                                "files",
                                mapper.createArrayNode()
                                        .add(mapper.createObjectNode()
                                                .put("path", "main.py")
                                                .put("language", "python")
                                                .put("content", "print(2)")
                                                .put("tutorContent", "print(1)")))));

        ResponseEntity<LessonSummary[]> list = http.getForEntity("/api/lessons", LessonSummary[].class);
        assertEquals(HttpStatus.OK, list.getStatusCode());
        assertTrue(java.util.Arrays.stream(list.getBody()).anyMatch(item -> id.equals(item.id())));

        ResponseEntity<LessonDetail> detail = http.getForEntity("/api/lessons/" + id, LessonDetail.class);
        assertEquals(HttpStatus.OK, detail.getStatusCode());
        LessonDetail body = detail.getBody();
        assertEquals("binary search", body.topic());
        assertEquals(2, body.events().size());
        assertEquals("say", body.events().getFirst().type());
        assertEquals("main.py", body.files().getFirst().name());
        assertEquals("print(2)", body.files().getFirst().content());
        assertEquals("print(1)", body.files().getFirst().tutorContent());
        assertEquals("review", body.progress().getFirst().kind());

        http.delete("/api/lessons/" + id);
        assertEquals(HttpStatus.NOT_FOUND, http.getForEntity("/api/lessons/" + id, Void.class).getStatusCode());
        assertTrue(store.list().stream().noneMatch(item -> id.equals(item.id())));
    }

    @Test
    void restReplacesFilesIncludingUserCreatedOnes() {
        UUID id = UUID.randomUUID();
        store.create(id, "notes");
        ResponseEntity<Void> put = http.exchange(
                "/api/lessons/" + id + "/files",
                org.springframework.http.HttpMethod.PUT,
                new org.springframework.http.HttpEntity<>(List.of(
                        new LessonDtos.LessonFile("main.py", "python", "print(1)", "print(1)", "tutor"),
                        new LessonDtos.LessonFile("notes.py", "python", "print(2)", "print(2)", "user"))),
                Void.class);
        assertEquals(HttpStatus.NO_CONTENT, put.getStatusCode());
        LessonDetail body = http.getForEntity("/api/lessons/" + id, LessonDetail.class).getBody();
        assertEquals(2, body.files().size());
        assertEquals("user", body.files().get(1).origin());
        assertEquals("notes.py", body.files().get(1).name());
    }

    @Test
    void liveLessonIsSavedWithoutBlockingTheStream() throws Exception {
        RecordingSocket socket = RecordingSocket.open("persist-1");
        SessionState state = lessons.start(socket.session, "Spring Boot and Angular");
        socket.awaitAskUserCount(1, 5);
        lessons.answer(socket.session, "the HTTP response");
        socket.awaitTerminal(5);

        int expectedEvents = state.events().size();
        LessonDetail saved = awaitDetail(
                state.persistedId(),
                5,
                detail -> detail.events().size() >= expectedEvents
                        && detail.events().stream().anyMatch(event -> "ask_user".equals(event.type()))
                        && detail.files().stream().anyMatch(file -> file.name().contains("GreetingController.java")));
        assertEquals("Spring Boot and Angular", saved.topic());
        assertFalse(saved.events().isEmpty());
        assertTrue(saved.events().stream().anyMatch(event -> "ask_user".equals(event.type())));
    }

    @Test
    void recorderQueuesWritesAndKeepsGoingIfTheStoreIsSlow() {
        SessionState state = new SessionState("mem", "queues");
        Instant before = Instant.now();
        recorder.started(state);
        recorder.event(
                state,
                new TutorEvent("s1", "say", null, "Hi", null, null, null, null, null, null, null));
        Instant after = Instant.now();
        assertTrue(after.toEpochMilli() - before.toEpochMilli() < 200);

        LessonDetail saved = awaitDetail(state.persistedId(), 5, detail -> !detail.events().isEmpty());
        assertEquals("queues", saved.topic());
        assertEquals(1, saved.events().size());
    }

    private LessonDetail awaitDetail(
            UUID id, int seconds, java.util.function.Predicate<LessonDetail> ready) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(seconds);
        while (System.nanoTime() < deadline) {
            var found = store.detail(id);
            if (found.isPresent() && ready.test(found.get())) {
                return found.get();
            }
            try {
                Thread.sleep(20);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        return store.detail(id).orElseThrow(() -> new AssertionError("Lesson was not persisted: " + id));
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
                if (payload.contains("\"type\":\"done\"") || payload.contains("\"type\":\"error\"")) {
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

        void awaitAskUserCount(int count, int seconds) throws Exception {
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(seconds);
            while (System.nanoTime() < deadline) {
                long seen = 0;
                for (String payload : payloads) {
                    if (payload.contains("\"type\":\"ask_user\"")) {
                        seen++;
                    }
                }
                if (seen >= count) {
                    return;
                }
                Thread.sleep(15);
            }
            throw new AssertionError("Did not see " + count + " ask_user events");
        }
    }
}
