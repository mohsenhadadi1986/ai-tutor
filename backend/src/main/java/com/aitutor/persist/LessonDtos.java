package com.aitutor.persist;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.aitutor.event.TutorEvent;
import com.fasterxml.jackson.databind.JsonNode;

public final class LessonDtos {
    private LessonDtos() {}

    public record LessonSummary(UUID id, String topic, Instant createdAt) {}

    public record LessonFile(String name, String language, String content, String tutorContent, String origin) {
        public LessonFile(String name, String language, String content, String tutorContent) {
            this(name, language, content, tutorContent, "tutor");
        }
    }

    public record UserProgress(String kind, Instant createdAt, JsonNode payload) {}

    public record LessonDetail(
            UUID id,
            String topic,
            Instant createdAt,
            List<TutorEvent> events,
            List<LessonFile> files,
            List<UserProgress> progress) {}
}
