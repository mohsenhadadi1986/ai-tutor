package com.aitutor.persist;

import com.aitutor.event.TutorEvent;
import com.aitutor.lesson.LessonSnapshot;

public record StoredLessonFile(String name, String language, String content, String tutorContent) {
    public static StoredLessonFile fromEvent(TutorEvent event) {
        if (event == null || !"editor_type".equals(event.type())) {
            return null;
        }
        String name = event.file() == null || event.file().isBlank()
                ? defaultName(event.language())
                : event.file().trim();
        String language = event.language() == null ? "" : event.language();
        String code = event.code() == null ? "" : event.code();
        return new StoredLessonFile(name, language, code, code);
    }

    public static StoredLessonFile fromSnap(LessonSnapshot.FileSnap snap) {
        if (snap == null || snap.path() == null || snap.path().isBlank()) {
            return null;
        }
        String language = snap.language() == null ? "" : snap.language();
        String content = snap.content() == null ? "" : snap.content();
        String tutor = snap.tutorContent() == null || snap.tutorContent().isBlank() ? content : snap.tutorContent();
        return new StoredLessonFile(snap.path(), language, content, tutor);
    }

    static String defaultName(String language) {
        if (language == null) {
            return "snippet.txt";
        }
        return switch (language.toLowerCase()) {
            case "python" -> "main.py";
            case "java" -> "Main.java";
            case "typescript" -> "main.ts";
            case "javascript" -> "main.js";
            default -> "snippet.txt";
        };
    }
}
