package com.aitutor.persist;

import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "session_event")
public class SessionEventEntity {
    @Id
    private UUID id;

    @Column(name = "lesson_id", nullable = false)
    private UUID lessonId;

    @Column(nullable = false)
    private int seq;

    @Column(name = "event_json", nullable = false, columnDefinition = "TEXT")
    private String eventJson;

    protected SessionEventEntity() {}

    public SessionEventEntity(UUID id, UUID lessonId, int seq, String eventJson) {
        this.id = id;
        this.lessonId = lessonId;
        this.seq = seq;
        this.eventJson = eventJson;
    }

    public UUID getId() {
        return id;
    }

    public UUID getLessonId() {
        return lessonId;
    }

    public int getSeq() {
        return seq;
    }

    public String getEventJson() {
        return eventJson;
    }
}
