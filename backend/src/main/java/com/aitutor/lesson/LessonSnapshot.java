package com.aitutor.lesson;

import java.util.ArrayList;
import java.util.List;

import com.fasterxml.jackson.databind.JsonNode;

/** Client snapshot sent with an interrupt question or a code review. Not part of the TutorEvent contract. */
public record LessonSnapshot(
        String question,
        String lastEventId,
        List<FileSnap> files,
        List<BoardSnap> board,
        List<String> spoken,
        String reason,
        LastRun lastRun,
        String activePath) {

    public LessonSnapshot(
            String question, String lastEventId, List<FileSnap> files, List<BoardSnap> board, List<String> spoken) {
        this(question, lastEventId, files, board, spoken, "", null, "");
    }

    public record FileSnap(String path, String language, String content, String tutorContent, String diff, String origin) {
        public FileSnap(String path, String language, String content) {
            this(path, language, content, "", "", "");
        }

        public FileSnap(String path, String language, String content, String tutorContent, String diff) {
            this(path, language, content, tutorContent, diff, "");
        }

        public boolean changed() {
            if (diff != null && !diff.isBlank()) {
                return true;
            }
            if (tutorContent == null || tutorContent.isBlank()) {
                return false;
            }
            return !tutorContent.equals(content == null ? "" : content);
        }
    }

    public record BoardSnap(String mode, String content) {}

    public record LastRun(
            String path, String language, String stdout, String stderr, String status, int figureCount, String summary) {
        public LastRun(String path, String language, String stdout, String stderr, String status) {
            this(path, language, stdout, stderr, status, 0, "");
        }

        public boolean failed() {
            return status == null || status.isBlank() || !"ok".equalsIgnoreCase(status);
        }

        public boolean succeeded() {
            return "ok".equalsIgnoreCase(status);
        }

        public boolean hasFigures() {
            return figureCount > 0;
        }
    }

    public static LessonSnapshot from(JsonNode node) {
        if (node == null || node.isNull() || node.isMissingNode()) {
            return new LessonSnapshot("", "", List.of(), List.of(), List.of(), "", null, "");
        }
        String reason = text(node, "reason");
        if (reason.isEmpty() && "review".equalsIgnoreCase(text(node, "type"))) {
            reason = "check";
        }
        return new LessonSnapshot(
                text(node, "question"),
                text(node, "lastEventId"),
                files(node.get("files")),
                board(node.get("board")),
                spoken(node.get("spoken")),
                reason,
                lastRun(node.get("lastRun")),
                text(node, "activePath"));
    }

    public boolean hasQuestion() {
        return question != null && !question.isBlank();
    }

    public boolean hasReview() {
        if (reason == null || reason.isBlank()) {
            return false;
        }
        String value = reason.toLowerCase();
        return "check".equals(value)
                || "run_error".equals(value)
                || "exercise".equals(value)
                || "review".equals(value)
                || "run_result".equals(value);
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
            files.add(new FileSnap(
                    path,
                    text(item, "language"),
                    clip(text(item, "content"), 12_000),
                    clip(text(item, "tutorContent"), 12_000),
                    clip(text(item, "diff"), 8_000),
                    text(item, "origin")));
        }
        files.sort((a, b) -> Integer.compare(fileRank(b), fileRank(a)));
        if (files.size() > 20) {
            files = new ArrayList<>(files.subList(0, 20));
        }
        return List.copyOf(files);
    }

    private static int fileRank(FileSnap file) {
        int rank = 0;
        if (file.changed()) {
            rank += 4;
        }
        if ("project".equals(file.origin()) || "user".equals(file.origin())) {
            rank += 1;
        }
        return rank;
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
            notes.add(new BoardSnap(mode.isEmpty() ? "text" : mode, clip(content, 500)));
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

    private static LastRun lastRun(JsonNode node) {
        if (node == null || !node.isObject()) {
            return null;
        }
        String path = text(node, "path");
        String status = text(node, "status");
        String stderr = clip(text(node, "stderr"), 2_000);
        String stdout = clip(text(node, "stdout"), 2_000);
        int figures = node.path("figureCount").asInt(0);
        String summary = clip(text(node, "summary"), 4_000);
        if (path.isEmpty() && status.isEmpty() && stderr.isEmpty() && stdout.isEmpty() && figures == 0) {
            return null;
        }
        return new LastRun(path, text(node, "language"), stdout, stderr, status, Math.max(0, figures), summary);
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
