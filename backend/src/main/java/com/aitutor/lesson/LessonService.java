package com.aitutor.lesson;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import com.aitutor.event.TutorEvent;
import com.aitutor.llm.LlmErrors;
import com.aitutor.llm.LlmException;
import com.aitutor.llm.LlmProvider;
import com.aitutor.project.ProjectStore;
import com.aitutor.project.StudentProject;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

@Service
public class LessonService {
    private static final Logger log = LoggerFactory.getLogger(LessonService.class);

    private final LlmProvider llm;
    private final SessionStore sessions;
    private final ObjectMapper mapper;
    private final LessonRecorder recorder;
    private final ProjectStore projects;
    private final ExecutorService workers = Executors.newVirtualThreadPerTaskExecutor();

    LessonService(LlmProvider llm, SessionStore sessions, ObjectMapper mapper) {
        this(llm, sessions, mapper, new LessonRecorder() {}, null);
    }

    @Autowired
    public LessonService(
            LlmProvider llm, SessionStore sessions, ObjectMapper mapper, LessonRecorder recorder, ProjectStore projects) {
        this.llm = llm;
        this.sessions = sessions;
        this.mapper = mapper;
        this.recorder = recorder == null ? new LessonRecorder() {} : recorder;
        this.projects = projects;
    }

    public SessionState start(WebSocketSession socket, String topic) {
        return start(socket, topic, null);
    }

    public SessionState start(WebSocketSession socket, String topic, String projectId) {
        interrupt(socket.getId());
        String trimmed = topic == null ? "" : topic.trim();
        if (trimmed.isEmpty()) {
            send(socket, Map.of("type", "error", "message", "Topic is required."));
            return null;
        }
        SessionState state = new SessionState(socket.getId(), trimmed, loadProject(projectId));
        sessions.put(state);
        recorder.started(state);
        StreamCancel cancel = state.beginTurn();
        send(socket, Map.of("type", "session", "sessionId", state.persistedId().toString(), "provider", llm.id()));
        send(socket, LessonProgress.payload(LessonProgress.PLANNING));
        workers.execute(() -> generate(socket, state, cancel, null));
        return state;
    }

    public void ask(WebSocketSession socket, LessonSnapshot snapshot) {
        SessionState state = sessions.get(socket.getId());
        if (state == null) {
            send(socket, Map.of("type", "error", "message", "No lesson is running."));
            return;
        }
        if (snapshot == null || !snapshot.hasQuestion()) {
            interrupt(socket.getId());
            return;
        }
        recorder.progress(state, "edit", snapshot);
        StreamCancel cancel = state.beginTurn();
        send(socket, LessonProgress.payload(LessonProgress.PLANNING));
        workers.execute(() -> generate(socket, state, cancel, snapshot));
    }

    public void review(WebSocketSession socket, LessonSnapshot snapshot) {
        SessionState state = sessions.get(socket.getId());
        if (state == null) {
            send(socket, Map.of("type", "error", "message", "No lesson is running."));
            return;
        }
        LessonSnapshot review = snapshot == null ? emptyReview() : snapshot;
        recorder.progress(state, "review", review);
        StreamCancel cancel = state.beginTurn();
        send(socket, LessonProgress.payload(LessonProgress.PLANNING));
        workers.execute(() -> generate(socket, state, cancel, review));
    }

    public void answer(WebSocketSession socket, String text) {
        SessionState state = sessions.get(socket.getId());
        if (state == null) {
            return;
        }
        String trimmed = text == null ? "" : text.trim();
        if (trimmed.isEmpty()) {
            return;
        }
        state.completeAnswer(trimmed);
        recorder.progress(state, "answer", Map.of("text", trimmed));
    }

    public void saveFiles(WebSocketSession socket, List<com.aitutor.persist.LessonDtos.LessonFile> files) {
        SessionState state = sessions.get(socket.getId());
        if (state == null) {
            return;
        }
        recorder.files(state, files == null ? List.of() : files);
    }

    public void interrupt(String sessionId) {
        SessionState state = sessions.get(sessionId);
        if (state != null) {
            state.stop();
        }
    }

    public void close(String sessionId) {
        sessions.remove(sessionId);
    }

    private void generate(WebSocketSession socket, SessionState state, StreamCancel cancel, LessonSnapshot snapshot) {
        EventStreamParser parser = new EventStreamParser(mapper, new TutorEventValidator());
        EventGroupBuffer groups = new EventGroupBuffer();
        ProgressSink progress = new ProgressSink(socket);
        int emitted = 0;
        try {
            send(socket, LessonProgress.payload(LessonProgress.PLANNING));
            LlmProvider.ChunkConsumer chunks = chunk -> {
                emit(socket, state, cancel, groups.accept(parser.push(chunk)), progress);
            };
            StudentProject project = state.project();
            if (snapshot != null && snapshot.hasReview()) {
                llm.review(state.topic(), snapshot, project, cancel, chunks);
            } else if (snapshot != null && snapshot.hasQuestion()) {
                llm.followUp(state.topic(), snapshot, project, cancel, chunks);
            } else {
                llm.stream(state.topic(), project, cancel, chunks);
            }
            emitted += emit(socket, state, cancel, groups.accept(parser.finish()), progress);
            emitted += emit(socket, state, cancel, groups.finish(), progress);
            if (!cancel.get()) {
                if (emitted + progress.emitted() == 0) {
                    send(
                            socket,
                            Map.of(
                                    "type",
                                    "error",
                                    "code",
                                    LlmErrors.INVALID_FORMAT,
                                    "message",
                                    LlmErrors.MSG_FORMAT));
                } else {
                    send(socket, Map.of("type", "done"));
                }
            }
        } catch (Exception ex) {
            if (cancel.get()) {
                return;
            }
            log.warn("Lesson stream failed for session {}", state.id(), ex);
            LlmException mapped = LlmErrors.fromThrowable(ex, null);
            send(socket, Map.of("type", "error", "code", mapped.code(), "message", mapped.getMessage()));
        }
    }

    private int emit(
            WebSocketSession socket,
            SessionState state,
            StreamCancel cancel,
            Iterable<TutorEvent> events,
            ProgressSink progress)
            throws IOException {
        int count = 0;
        for (TutorEvent event : events) {
            if (cancel.get()) {
                return count;
            }
            state.add(event);
            recorder.event(state, event);
            progress.note(event);
            send(socket, Map.of("type", "event", "event", event));
            count++;
            if (!"ask_user".equals(event.type())) {
                continue;
            }
            String answer = state.awaitAnswer();
            if (cancel.get() || answer == null || answer.isBlank()) {
                return count;
            }
            TutorEvent ack = ackEvent(event.id(), answer);
            state.add(ack);
            recorder.event(state, ack);
            send(socket, Map.of("type", "event", "event", ack));
            count++;
        }
        return count;
    }

    private final class ProgressSink {
        private final WebSocketSession socket;
        private String stage = LessonProgress.PLANNING;
        private int emitted;

        private ProgressSink(WebSocketSession socket) {
            this.socket = socket;
        }

        void note(TutorEvent event) {
            emitted++;
            String next = LessonProgress.stageForEvent(event.type());
            if (rank(next) > rank(stage)) {
                stage = next;
                send(socket, LessonProgress.payload(stage));
            }
        }

        int emitted() {
            return emitted;
        }

        private static int rank(String value) {
            return switch (value) {
                case LessonProgress.WRITING_BOARD -> 1;
                case LessonProgress.WRITING_CODE -> 2;
                case LessonProgress.CHECKING -> 3;
                default -> 0;
            };
        }
    }

    private StudentProject loadProject(String projectId) {
        if (projects == null || projectId == null || projectId.isBlank()) {
            return null;
        }
        try {
            return projects.get(java.util.UUID.fromString(projectId.trim())).orElse(null);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static LessonSnapshot emptyReview() {
        return new LessonSnapshot("", "", List.of(), List.of(), List.of(), "check", null, "");
    }

    private static TutorEvent ackEvent(String askId, String answer) {
        String id = askId == null || askId.isBlank() ? "ack" : "ack-" + askId;
        return new TutorEvent(
                id,
                "say",
                null,
                "You said: " + answer.trim() + ". Let's continue.",
                null,
                null,
                null,
                null,
                null,
                null,
                null);
    }

    private void send(WebSocketSession socket, Object payload) {
        if (!socket.isOpen()) {
            return;
        }
        try {
            String json = mapper.writeValueAsString(payload);
            synchronized (socket) {
                if (socket.isOpen()) {
                    socket.sendMessage(new TextMessage(json));
                }
            }
        } catch (Exception ex) {
            log.debug("Could not send to session {}", socket.getId(), ex);
        }
    }
}
