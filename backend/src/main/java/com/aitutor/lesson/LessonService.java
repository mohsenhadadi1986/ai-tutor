package com.aitutor.lesson;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import com.aitutor.event.TutorEvent;
import com.aitutor.llm.LlmProvider;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

@Service
public class LessonService {
    private static final Logger log = LoggerFactory.getLogger(LessonService.class);

    private final LlmProvider llm;
    private final SessionStore sessions;
    private final ObjectMapper mapper;
    private final ExecutorService workers = Executors.newVirtualThreadPerTaskExecutor();

    public LessonService(LlmProvider llm, SessionStore sessions, ObjectMapper mapper) {
        this.llm = llm;
        this.sessions = sessions;
        this.mapper = mapper;
    }

    public SessionState start(WebSocketSession socket, String topic) {
        interrupt(socket.getId());
        String trimmed = topic == null ? "" : topic.trim();
        if (trimmed.isEmpty()) {
            send(socket, Map.of("type", "error", "message", "Topic is required."));
            return null;
        }
        SessionState state = new SessionState(socket.getId(), trimmed);
        sessions.put(state);
        send(socket, Map.of("type", "session", "sessionId", state.id(), "provider", llm.id()));
        workers.execute(() -> generate(socket, state));
        return state;
    }

    public void interrupt(String sessionId) {
        SessionState state = sessions.get(sessionId);
        if (state != null) {
            state.cancel().cancel();
        }
    }

    public void close(String sessionId) {
        sessions.remove(sessionId);
    }

    private void generate(WebSocketSession socket, SessionState state) {
        EventStreamParser parser = new EventStreamParser(mapper, new TutorEventValidator());
        try {
            llm.stream(state.topic(), state.cancel(), chunk -> emit(socket, state, parser.push(chunk)));
            emit(socket, state, parser.finish());
            if (!state.cancel().get()) {
                send(socket, Map.of("type", "done"));
            }
        } catch (Exception ex) {
            if (state.cancel().get()) {
                return;
            }
            log.warn("Lesson stream failed for session {}", state.id(), ex);
            send(socket, Map.of("type", "error", "message", "The tutor could not finish this lesson. Try again."));
        }
    }

    private void emit(WebSocketSession socket, SessionState state, Iterable<TutorEvent> events) throws IOException {
        for (TutorEvent event : events) {
            if (state.cancel().get()) {
                return;
            }
            state.add(event);
            send(socket, Map.of("type", "event", "event", event));
        }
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
