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

import com.aitutor.llm.LlmErrors;
import com.aitutor.llm.LlmException;
import com.aitutor.llm.LlmProvider;
import com.aitutor.llm.MockLlmProvider;
import com.aitutor.project.ImportedFile;
import com.aitutor.project.ProjectIndexer;
import com.aitutor.project.ProjectStore;
import com.aitutor.project.StudentProject;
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

        service.start(socket.session, "Python HTTP API");
        socket.awaitAskUserCount(1, 5);
        service.answer(socket.session, "the HTTP response");
        socket.awaitTerminal(5);

        List<String> types = socket.messageTypes();
        assertEquals("session", types.getFirst());
        assertEquals("done", types.getLast());
        assertTrue(types.contains("progress"));
        assertTrue(socket.progressStages().contains("planning"));
        assertTrue(socket.progressStages().contains("writing_board"));
        assertTrue(socket.eventTexts().stream().anyMatch(text -> text.contains("Got it") && text.contains("next I'll")));
        assertTrue(socket.eventCount() >= 8);
        assertTrue(
                socket.eventTypes()
                        .containsAll(List.of("say", "board_write", "editor_type", "highlight", "run", "ask_user")));
        assertTrue(socket.files().contains("examples/hello_api.py"));
        assertTrue(socket.boardContents().stream().anyMatch(content -> content.contains("/hello?name=Mohsen")));
        assertTrue(socket.boardContents().stream()
                .noneMatch(content -> content.contains("Mohsenshouldgreet")
                        || content.equals("name=Mohsen should greet Mohsen")));
        assertTrue(socket.files().stream().noneMatch(file -> file.contains("GreetingController")));
        assertTrue(socket.files().stream().noneMatch(file -> file.contains("two_sum")));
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
    void askUserDoesNotFinishUntilTheStudentAnswers() throws Exception {
        RecordingSocket socket = RecordingSocket.open("s4");
        LessonService service = new LessonService(new MockLlmProvider(mapper), new SessionStore(), mapper);
        service.start(socket.session, "Python HTTP API");
        socket.awaitAskUserCount(1, 5);
        Thread.sleep(80);
        assertTrue(socket.messageTypes().stream().noneMatch("done"::equals));
        service.answer(socket.session, "HTTP");
        socket.awaitTerminal(5);
        assertTrue(socket.eventIds().contains("wrap"));
    }

    @Test
    void askCancelsTheStreamAndContinuesAfterAnAnswer() throws Exception {
        RecordingSocket socket = RecordingSocket.open("s5");
        LessonService service = new LessonService(new MockLlmProvider(mapper), new SessionStore(), mapper);
        service.start(socket.session, "Python HTTP API");
        socket.awaitAskUserCount(1, 5);

        service.ask(
                socket.session,
                LessonSnapshot.from(mapper.readTree(
                        """
                        {
                          "question": "why this path?",
                          "lastEventId": "hello-mark",
                          "files": [{"path": "examples/hello_api.py", "language": "python", "content": "print(1)"}],
                          "board": [{"mode": "text", "content": "API"}],
                          "spoken": ["I will type one Python file."]
                        }
                        """)));
        socket.awaitEventText("You asked: why this path?", 5);
        socket.awaitAskUserCount(2, 5);
        service.answer(socket.session, "the HTTP response");
        socket.awaitTerminal(5);

        assertTrue(socket.eventIds().contains("q-ans"));
        assertTrue(socket.eventIds().contains("q-board"));
        assertTrue(socket.eventIds().contains("harder-run"));
        assertTrue(socket.eventIds().contains("wrap"));
        assertTrue(socket.files().contains("examples/hello_api.py"));
    }

    @Test
    void reviewStreamsAHintThenAFix() throws Exception {
        RecordingSocket socket = RecordingSocket.open("s6");
        LessonService service = new LessonService(new MockLlmProvider(mapper), new SessionStore(), mapper);
        service.start(socket.session, "Python HTTP API");
        socket.awaitAskUserCount(1, 5);

        String tutor = com.aitutor.llm.MockLesson.helloApiPython();
        String broken = tutor.replace("if path == \"/hello\":", "if False:");
        service.review(
                socket.session,
                LessonSnapshot.from(mapper.readTree(
                        """
                        {
                          "type":"review",
                          "reason":"check",
                          "lastEventId":"check",
                          "files":[{
                            "path":"examples/hello_api.py",
                            "language":"python",
                            "content":%s,
                            "tutorContent":%s
                          }]
                        }
                        """
                                .formatted(
                                        mapper.writeValueAsString(broken), mapper.writeValueAsString(tutor)))));
        socket.awaitEventText("Hint first", 5);
        socket.awaitTerminal(5);

        assertTrue(socket.eventIds().contains("review-hint"));
        assertTrue(socket.eventIds().contains("review-code"));
        assertTrue(socket.eventIds().contains("review-run"));
        assertTrue(socket.eventTypes().contains("highlight"));
    }

    @Test
    void projectLessonOpensTheImportedFile() throws Exception {
        var files = List.of(new ImportedFile("src/Hello.java", "java", "class Hello {\n  void greet() {}\n}\n"));
        var project = new StudentProject(
                java.util.UUID.randomUUID(), "zip", "demo", ProjectIndexer.index(files, 0), files);
        ProjectStore store = mock(ProjectStore.class);
        when(store.get(project.id())).thenReturn(java.util.Optional.of(project));
        RecordingSocket socket = RecordingSocket.open("s7");
        LessonService service =
                new LessonService(new MockLlmProvider(mapper), new SessionStore(), mapper, new LessonRecorder() {}, store);

        service.start(socket.session, "explain Hello", project.id().toString());
        socket.awaitAskUserCount(1, 5);
        assertTrue(socket.files().contains("src/Hello.java"));
        assertTrue(socket.eventTexts().stream().anyMatch(text -> text.contains("demo")));
        service.answer(socket.session, "ok");
        socket.awaitTerminal(5);
    }

    @Test
    void injectsABoardFormulaWhenSpeechHasMathAndTheBoardDoesNot() throws Exception {
        LlmProvider llm = (topic, cancel, chunks) -> chunks.accept(
                "[{\"id\":\"s\",\"type\":\"say\",\"text\":\"The energy is E_n = n^2 \\\\pi^2 \\\\hbar^2 / (2m L^2).\"},"
                        + "{\"id\":\"t\",\"type\":\"say\",\"text\":\"Next.\"}]");
        RecordingSocket socket = RecordingSocket.open("s-formula");
        LessonService service = new LessonService(llm, new SessionStore(), mapper);
        service.start(socket.session, "particle in a box");
        socket.awaitTerminal(5);
        assertTrue(socket.eventTypes().contains("board_write"));
        assertTrue(socket.boardContents().stream().anyMatch(content -> content.contains("E_n")));
        assertTrue(socket.boardEmphasis().contains("formula"));
    }

    @Test
    void mapsProviderCreditErrorsToATypedMessage() throws Exception {
        LlmProvider llm = (topic, cancel, chunks) -> {
            throw new LlmException(LlmErrors.INSUFFICIENT_CREDIT, LlmErrors.MSG_CREDIT, 402);
        };
        RecordingSocket socket = RecordingSocket.open("s-credit");
        LessonService service = new LessonService(llm, new SessionStore(), mapper);
        service.start(socket.session, "particle in a box");
        socket.awaitTerminal(5);
        JsonNode error = socket.lastOfType("error");
        assertEquals("insufficient_credit", error.path("code").asText());
        assertEquals("Insufficient API credit", error.path("message").asText());
        assertTrue(!error.toString().toLowerCase().contains("sk-"));
    }

    @Test
    void emptyModelOutputIsInvalidLessonFormat() throws Exception {
        LlmProvider llm = (topic, cancel, chunks) -> {};
        RecordingSocket socket = RecordingSocket.open("s-empty");
        LessonService service = new LessonService(llm, new SessionStore(), mapper);
        service.start(socket.session, "particle in a box");
        socket.awaitTerminal(5);
        JsonNode error = socket.lastOfType("error");
        assertEquals("invalid_format", error.path("code").asText());
        assertEquals("Model returned invalid lesson format", error.path("message").asText());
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

        List<String> eventIds() throws Exception {
            return eventNodes().stream().map(node -> node.path("id").asText()).toList();
        }

        List<String> boardContents() throws Exception {
            return eventNodes().stream()
                    .filter(node -> "board_write".equals(node.path("type").asText()))
                    .map(node -> node.path("content").asText())
                    .toList();
        }

        List<String> boardEmphasis() throws Exception {
            return eventNodes().stream()
                    .filter(node -> "board_write".equals(node.path("type").asText()))
                    .map(node -> node.path("emphasis").asText())
                    .toList();
        }

        List<String> eventTexts() throws Exception {
            List<String> texts = new ArrayList<>();
            for (JsonNode node : eventNodes()) {
                if (node.hasNonNull("text")) {
                    texts.add(node.path("text").asText());
                }
            }
            return texts;
        }

        void awaitAskUserCount(int count, int seconds) throws Exception {
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(seconds);
            while (System.nanoTime() < deadline) {
                long seen = eventTypes().stream().filter("ask_user"::equals).count();
                if (seen >= count) {
                    return;
                }
                Thread.sleep(15);
            }
            throw new AssertionError("Did not see " + count + " ask_user events");
        }

        void awaitEventText(String snippet, int seconds) throws Exception {
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(seconds);
            while (System.nanoTime() < deadline) {
                if (eventTexts().stream().anyMatch(text -> text.contains(snippet))) {
                    return;
                }
                Thread.sleep(15);
            }
            throw new AssertionError("Did not see event text: " + snippet);
        }

        List<String> progressStages() throws Exception {
            List<String> stages = new ArrayList<>();
            for (String payload : payloads) {
                JsonNode node = mapper.readTree(payload);
                if ("progress".equals(node.path("type").asText())) {
                    stages.add(node.path("stage").asText());
                }
            }
            return stages;
        }

        JsonNode lastOfType(String type) throws Exception {
            JsonNode last = null;
            for (String payload : payloads) {
                JsonNode node = mapper.readTree(payload);
                if (type.equals(node.path("type").asText())) {
                    last = node;
                }
            }
            if (last == null) {
                throw new AssertionError("No message of type " + type);
            }
            return last;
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
