package com.aitutor.lesson;

import java.util.Map;

/** WebSocket progress payload while a lesson is being generated. */
public final class LessonProgress {

    public static final String PLANNING = "planning";
    public static final String WRITING_BOARD = "writing_board";
    public static final String WRITING_CODE = "writing_code";
    public static final String CHECKING = "checking";

    private LessonProgress() {}

    public static Map<String, Object> payload(String stage) {
        String id = stage == null || stage.isBlank() ? PLANNING : stage;
        return Map.of(
                "type",
                "progress",
                "stage",
                id,
                "message",
                message(id),
                "percent",
                percent(id));
    }

    public static String message(String stage) {
        return switch (stage == null ? "" : stage) {
            case WRITING_BOARD -> "Writing board...";
            case WRITING_CODE -> "Writing code...";
            case CHECKING -> "Checking...";
            default -> "Planning...";
        };
    }

    public static int percent(String stage) {
        return switch (stage == null ? "" : stage) {
            case WRITING_BOARD -> 40;
            case WRITING_CODE -> 70;
            case CHECKING -> 90;
            default -> 12;
        };
    }

    public static String stageForEvent(String type) {
        if (type == null) {
            return PLANNING;
        }
        return switch (type) {
            case "board_write" -> WRITING_BOARD;
            case "editor_type", "highlight" -> WRITING_CODE;
            case "run", "ask_user" -> CHECKING;
            default -> PLANNING;
        };
    }
}
