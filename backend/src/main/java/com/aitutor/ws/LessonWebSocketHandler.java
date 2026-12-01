package com.aitutor.ws;

import java.util.ArrayList;
import java.util.List;

import com.aitutor.lesson.LessonService;
import com.aitutor.lesson.LessonSnapshot;
import com.aitutor.persist.LessonDtos.LessonFile;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@Component
public class LessonWebSocketHandler extends TextWebSocketHandler {
    private final LessonService lessons;
    private final ObjectMapper mapper;

    public LessonWebSocketHandler(LessonService lessons, ObjectMapper mapper) {
        this.lessons = lessons;
        this.mapper = mapper;
    }

    @Override
    public void handleTextMessage(WebSocketSession session, TextMessage message) {
        JsonNode node;
        try {
            node = mapper.readTree(message.getPayload());
        } catch (Exception ex) {
            return;
        }
        String type = node.path("type").asText("");
        if ("start".equals(type) || "start_lesson".equals(type)) {
            lessons.start(session, node.path("topic").asText(""), node.path("projectId").asText(""));
            return;
        }
        if ("ask".equals(type)) {
            lessons.ask(session, LessonSnapshot.from(node));
            return;
        }
        if ("review".equals(type) || "check".equals(type)) {
            lessons.review(session, LessonSnapshot.from(node));
            return;
        }
        if ("answer".equals(type)) {
            lessons.answer(session, node.path("text").asText(""));
            return;
        }
        if ("files".equals(type)) {
            lessons.saveFiles(session, filesFrom(node.path("files")));
            return;
        }
        if ("interrupt".equals(type)) {
            lessons.interrupt(session.getId());
        }
    }

    private static List<LessonFile> filesFrom(JsonNode node) {
        List<LessonFile> files = new ArrayList<>();
        if (node == null || !node.isArray()) {
            return files;
        }
        for (JsonNode item : node) {
            String name = text(item, "name");
            if (name.isBlank()) {
                name = text(item, "path");
            }
            if (name.isBlank()) {
                continue;
            }
            files.add(new LessonFile(
                    name,
                    text(item, "language"),
                    text(item, "content"),
                    text(item, "tutorContent"),
                    text(item, "origin")));
        }
        return files;
    }

    private static String text(JsonNode node, String field) {
        return node == null ? "" : node.path(field).asText("");
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        lessons.close(session.getId());
    }
}
