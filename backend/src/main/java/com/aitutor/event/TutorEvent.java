package com.aitutor.event;

import java.util.List;

/**
 * Lesson event. Matches the frontend {@code TutorEvent} interface.
 * {@code speed} is {@code "auto"} or a characters-per-second number.
 */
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
        List<Integer> lines) {
}
