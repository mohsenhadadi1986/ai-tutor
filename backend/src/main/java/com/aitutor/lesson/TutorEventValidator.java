package com.aitutor.lesson;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

import com.aitutor.event.TutorEvent;
import com.fasterxml.jackson.databind.JsonNode;

/** Repairs what it can and skips the rest so a bad model token never crashes a lesson. */
public final class TutorEventValidator {

    private static final Set<String> TYPES =
            Set.of("say", "board_write", "editor_type", "highlight", "run", "ask_user");
    private static final Set<String> BOARD_MODES = Set.of("text", "arrow", "box");

    private int nextId = 1;

    public Optional<TutorEvent> validate(JsonNode node) {
        if (node == null || !node.isObject()) {
            return Optional.empty();
        }
        String type = text(node, "type");
        if (type == null) {
            return Optional.empty();
        }
        type = type.toLowerCase(Locale.ROOT);
        if (!TYPES.contains(type)) {
            return Optional.empty();
        }
        String id = text(node, "id");
        if (id == null) {
            id = "evt-" + nextId;
        }
        nextId++;
        Boolean parallel = bool(node.get("parallelWithPrev"));
        try {
            return switch (type) {
                case "say", "ask_user" -> requireText(id, type, parallel, node);
                case "board_write" -> board(id, parallel, node);
                case "editor_type" -> editor(id, parallel, node);
                case "highlight" -> highlight(id, parallel, node);
                case "run" -> Optional.of(new TutorEvent(id, type, parallel, null, null, null, null, null, null, null, null));
                default -> Optional.empty();
            };
        } catch (RuntimeException ignored) {
            return Optional.empty();
        }
    }

    private Optional<TutorEvent> requireText(String id, String type, Boolean parallel, JsonNode node) {
        String text = text(node, "text");
        if (text == null) {
            return Optional.empty();
        }
        return Optional.of(new TutorEvent(id, type, parallel, text, null, null, null, null, null, null, null));
    }

    private Optional<TutorEvent> board(String id, Boolean parallel, JsonNode node) {
        String content = text(node, "content");
        if (content == null) {
            return Optional.empty();
        }
        String mode = text(node, "mode");
        if (mode == null || !BOARD_MODES.contains(mode)) {
            mode = "text";
        }
        return Optional.of(new TutorEvent(id, "board_write", parallel, null, mode, content, null, null, null, null, null));
    }

    private Optional<TutorEvent> editor(String id, Boolean parallel, JsonNode node) {
        String code = text(node, "code");
        if (code == null) {
            return Optional.empty();
        }
        String language = text(node, "language");
        if (language == null) {
            language = "plaintext";
        }
        Object speed = speed(node.get("speed"));
        String file = text(node, "file");
        return Optional.of(
                new TutorEvent(id, "editor_type", parallel, null, null, null, language, code, speed, null, file));
    }

    private Optional<TutorEvent> highlight(String id, Boolean parallel, JsonNode node) {
        JsonNode linesNode = node.get("lines");
        if (linesNode == null || !linesNode.isArray()) {
            return Optional.empty();
        }
        List<Integer> lines = new ArrayList<>();
        for (JsonNode line : linesNode) {
            if (line.isNumber()) {
                int value = line.asInt();
                if (value > 0) {
                    lines.add(value);
                }
            } else if (line.isTextual()) {
                try {
                    int value = Integer.parseInt(line.asText().trim());
                    if (value > 0) {
                        lines.add(value);
                    }
                } catch (NumberFormatException ignored) {
                    // skip this line number
                }
            }
        }
        if (lines.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(new TutorEvent(id, "highlight", parallel, null, null, null, null, null, null, List.copyOf(lines), null));
    }

    private static Object speed(JsonNode node) {
        if (node == null || node.isNull()) {
            return "auto";
        }
        if (node.isNumber()) {
            double value = node.asDouble();
            return value > 0 ? value : "auto";
        }
        String text = node.asText("").trim();
        if (text.isEmpty() || "auto".equalsIgnoreCase(text)) {
            return "auto";
        }
        try {
            double value = Double.parseDouble(text);
            return value > 0 ? value : "auto";
        } catch (NumberFormatException ignored) {
            return "auto";
        }
    }

    private static Boolean bool(JsonNode node) {
        if (node == null || node.isNull()) {
            return null;
        }
        if (node.isBoolean()) {
            return node.asBoolean() ? Boolean.TRUE : null;
        }
        if (node.isTextual() && "true".equalsIgnoreCase(node.asText())) {
            return Boolean.TRUE;
        }
        return null;
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        if (value == null || value.isNull()) {
            return null;
        }
        String text = value.asText("").trim();
        return text.isEmpty() ? null : text;
    }
}
