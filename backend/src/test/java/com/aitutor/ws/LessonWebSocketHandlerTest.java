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

        verify(lessons).start(session, "binary search");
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
    void closingTheSocketDropsTheSession() {
        LessonService lessons = mock(LessonService.class);
        WebSocketSession session = mock(WebSocketSession.class);
        when(session.getId()).thenReturn("abc");
        LessonWebSocketHandler handler = new LessonWebSocketHandler(lessons, new ObjectMapper());

        handler.afterConnectionClosed(session, CloseStatus.NORMAL);

        verify(lessons).close("abc");
    }
}
