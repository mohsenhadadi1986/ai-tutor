package com.aitutor.event;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Lesson event. Matches the frontend {@code TutorEvent} interface.
 * {@code speed} is {@code "auto"} or a characters-per-second number.
 * {@code file} is an optional editor path so a lesson can switch files.
 * {@code emphasis} is an optional board marker color (normal, formula, definition, result, warning).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record TutorEvent(
        String id,
        String type,
        Boolean parallelWithPrev,
        String text,
        String mode,
        String content,
        String language,
        String code,
        Object speed,
        List<Integer> lines,
        String file,
        String emphasis) {

    public TutorEvent(
            String id,
            String type,
            Boolean parallelWithPrev,
            String text,
            String mode,
            String content,
            String language,
            String code,
            Object speed,
            List<Integer> lines,
            String file) {
        this(id, type, parallelWithPrev, text, mode, content, language, code, speed, lines, file, null);
    }
}
