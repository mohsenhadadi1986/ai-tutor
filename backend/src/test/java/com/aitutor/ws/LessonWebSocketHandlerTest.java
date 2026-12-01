package com.aitutor.ws;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.aitutor.lesson.LessonService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

class LessonWebSocketHandlerTest {

    @Test
    void startLessonSendsTheTopicToTheService() throws Exception {
        LessonService lessons = mock(LessonService.class);
        WebSocketSession session = mock(WebSocketSession.class);
        LessonWebSocketHandler handler = new LessonWebSocketHandler(lessons, new ObjectMapper());

        handler.handleTextMessage(
                session, new TextMessage("{\"type\":\"start\",\"topic\":\"binary search\"}"));

        verify(lessons).start(session, "binary search", "");
    }

    @Test
    void startLessonForwardsProjectId() throws Exception {
        LessonService lessons = mock(LessonService.class);
        WebSocketSession session = mock(WebSocketSession.class);
        LessonWebSocketHandler handler = new LessonWebSocketHandler(lessons, new ObjectMapper());

        handler.handleTextMessage(
                session, new TextMessage("{\"type\":\"start\",\"topic\":\"my app\",\"projectId\":\"abc\"}"));

        verify(lessons).start(session, "my app", "abc");
    }

    @Test
    void interruptCancelsTheSession() throws Exception {
        LessonService lessons = mock(LessonService.class);
        WebSocketSession session = mock(WebSocketSession.class);
        when(session.getId()).thenReturn("abc");
        LessonWebSocketHandler handler = new LessonWebSocketHandler(lessons, new ObjectMapper());

        handler.handleTextMessage(session, new TextMessage("{\"type\":\"interrupt\"}"));

        verify(lessons).interrupt("abc");
    }

    @Test
    void askForwardsTheSnapshot() throws Exception {
        LessonService lessons = mock(LessonService.class);
        WebSocketSession session = mock(WebSocketSession.class);
        LessonWebSocketHandler handler = new LessonWebSocketHandler(lessons, new ObjectMapper());

        handler.handleTextMessage(
                session,
                new TextMessage(
                        "{\"type\":\"ask\",\"question\":\"why?\",\"lastEventId\":\"java-intro\",\"spoken\":[\"Hi\"]}"));

        verify(lessons).ask(org.mockito.ArgumentMatchers.eq(session), org.mockito.ArgumentMatchers.argThat(snapshot ->
                snapshot.hasQuestion()
                        && "why?".equals(snapshot.question())
                        && "java-intro".equals(snapshot.lastEventId())));
    }

    @Test
    void reviewForwardsTheSnapshot() throws Exception {
        LessonService lessons = mock(LessonService.class);
        WebSocketSession session = mock(WebSocketSession.class);
        LessonWebSocketHandler handler = new LessonWebSocketHandler(lessons, new ObjectMapper());

        handler.handleTextMessage(
                session,
                new TextMessage(
                        "{\"type\":\"review\",\"reason\":\"check\",\"files\":[{\"path\":\"a.py\",\"content\":\"x\"}]}"));

        verify(lessons).review(org.mockito.ArgumentMatchers.eq(session), org.mockito.ArgumentMatchers.argThat(snapshot ->
                snapshot.hasReview() && "check".equals(snapshot.reason()) && "a.py".equals(snapshot.files().getFirst().path())));
    }

    @Test
    void answerForwardsTheText() throws Exception {
        LessonService lessons = mock(LessonService.class);
        WebSocketSession session = mock(WebSocketSession.class);
        LessonWebSocketHandler handler = new LessonWebSocketHandler(lessons, new ObjectMapper());

        handler.handleTextMessage(session, new TextMessage("{\"type\":\"answer\",\"text\":\"HTTP\"}"));

        verify(lessons).answer(session, "HTTP");
    }

    @Test
    void filesForwardsTheSnapshot() throws Exception {
        LessonService lessons = mock(LessonService.class);
        WebSocketSession session = mock(WebSocketSession.class);
        LessonWebSocketHandler handler = new LessonWebSocketHandler(lessons, new ObjectMapper());

        handler.handleTextMessage(
                session,
                new TextMessage(
                        "{\"type\":\"files\",\"files\":[{\"path\":\"notes.py\",\"language\":\"python\",\"content\":\"print(1)\",\"origin\":\"user\"}]}"));

        verify(lessons).saveFiles(org.mockito.ArgumentMatchers.eq(session), org.mockito.ArgumentMatchers.argThat(files ->
                files.size() == 1
                        && "notes.py".equals(files.getFirst().name())
                        && "user".equals(files.getFirst().origin())));
    }

    @Test
    void closingTheSocketDropsTheSession() {
        LessonService lessons = mock(LessonService.class);
        WebSocketSession session = mock(WebSocketSession.class);
        when(session.getId()).thenReturn("abc");
        LessonWebSocketHandler handler = new LessonWebSocketHandler(lessons, new ObjectMapper());

        handler.afterConnectionClosed(session, CloseStatus.NORMAL);

        verify(lessons).close("abc");
    }
}
