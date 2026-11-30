package com.aitutor.lesson;

import java.util.ArrayList;
import java.util.List;

import com.fasterxml.jackson.databind.JsonNode;

/** Client snapshot sent with an interrupt question. Not part of the TutorEvent contract. */
public record LessonSnapshot(
        String question, String lastEventId, List<FileSnap> files, List<BoardSnap> board, List<String> spoken) {

    public record FileSnap(String path, String language, String content) {}

    public record BoardSnap(String mode, String content) {}

    public static LessonSnapshot from(JsonNode node) {
        if (node == null || node.isNull() || node.isMissingNode()) {
            return new LessonSnapshot("", "", List.of(), List.of(), List.of());
        }
        return new LessonSnapshot(
                text(node, "question"),
                text(node, "lastEventId"),
                files(node.get("files")),
                board(node.get("board")),
                spoken(node.get("spoken")));
    }

    public boolean hasQuestion() {
        return question != null && !question.isBlank();
    }

    private static List<FileSnap> files(JsonNode node) {
        if (node == null || !node.isArray()) {
            return List.of();
        }
        List<FileSnap> files = new ArrayList<>();
        for (JsonNode item : node) {
            String path = text(item, "path");
            if (path.isEmpty()) {
                continue;
            }
            files.add(new FileSnap(path, text(item, "language"), clip(text(item, "content"), 12_000)));
            if (files.size() >= 20) {
                break;
            }
        }
        return List.copyOf(files);
    }

    private static List<BoardSnap> board(JsonNode node) {
        if (node == null || !node.isArray()) {
            return List.of();
        }
        List<BoardSnap> notes = new ArrayList<>();
        for (JsonNode item : node) {
            String content = text(item, "content");
            if (content.isEmpty()) {
                continue;
            }
            String mode = text(item, "mode");
            notes.add(new BoardSnap(mode.isEmpty() ? "text" : mode, clip(content, 200)));
            if (notes.size() >= 16) {
                break;
            }
        }
        return List.copyOf(notes);
    }

    private static List<String> spoken(JsonNode node) {
        if (node == null || !node.isArray()) {
            return List.of();
        }
        List<String> lines = new ArrayList<>();
        int from = Math.max(0, node.size() - 8);
        for (int i = from; i < node.size(); i++) {
            String text = node.get(i).asText("").trim();
            if (!text.isEmpty()) {
                lines.add(clip(text, 400));
            }
        }
        return List.copyOf(lines);
    }

    private static String text(JsonNode node, String field) {
        if (node == null) {
            return "";
        }
        JsonNode value = node.get(field);
        if (value == null || value.isNull()) {
            return "";
        }
        return value.asText("").trim();
    }

    private static String clip(String text, int max) {
        return text.length() <= max ? text : text.substring(0, max);
    }
}
