package com.aitutor.persist;

import com.aitutor.event.TutorEvent;
import com.aitutor.lesson.LessonSnapshot;
import com.aitutor.persist.LessonDtos.LessonFile;

public record StoredLessonFile(String name, String language, String content, String tutorContent, String origin) {
    public StoredLessonFile(String name, String language, String content, String tutorContent) {
        this(name, language, content, tutorContent, "tutor");
    }

    public static StoredLessonFile fromDto(LessonFile file) {
        if (file == null) {
            return null;
        }
        String name = file.name() == null || file.name().isBlank() ? "" : file.name().trim();
        if (name.isBlank()) {
            return null;
        }
        return new StoredLessonFile(
                name,
                file.language() == null ? "" : file.language(),
                file.content() == null ? "" : file.content(),
                file.tutorContent() == null ? "" : file.tutorContent(),
                originOf(file.origin()));
    }

    public static StoredLessonFile fromEvent(TutorEvent event) {
        if (event == null || !"editor_type".equals(event.type())) {
            return null;
        }
        String name = event.file() == null || event.file().isBlank()
                ? defaultName(event.language())
                : event.file().trim();
        String language = event.language() == null ? "" : event.language();
        String code = event.code() == null ? "" : event.code();
        return new StoredLessonFile(name, language, code, code, "tutor");
    }

    public static StoredLessonFile fromSnap(LessonSnapshot.FileSnap snap) {
        if (snap == null || snap.path() == null || snap.path().isBlank()) {
            return null;
        }
        String language = snap.language() == null ? "" : snap.language();
        String content = snap.content() == null ? "" : snap.content();
        String tutor = snap.tutorContent() == null || snap.tutorContent().isBlank() ? content : snap.tutorContent();
        return new StoredLessonFile(snap.path(), language, content, tutor, originOf(snap.origin()));
    }

    public static String originOf(String origin) {
        if ("user".equals(origin) || "project".equals(origin)) {
            return origin;
        }
        return "tutor";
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
