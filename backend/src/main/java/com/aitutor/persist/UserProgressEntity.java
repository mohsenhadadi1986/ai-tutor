package com.aitutor.persist;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "user_progress")
public class UserProgressEntity {
    @Id
    private UUID id;

    @Column(name = "lesson_id", nullable = false)
    private UUID lessonId;

    @Column(nullable = false)
    private String kind;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "payload_json", nullable = false, columnDefinition = "TEXT")
    private String payloadJson;

    protected UserProgressEntity() {}

    public UserProgressEntity(UUID id, UUID lessonId, String kind, Instant createdAt, String payloadJson) {
        this.id = id;
        this.lessonId = lessonId;
        this.kind = kind;
        this.createdAt = createdAt;
        this.payloadJson = payloadJson;
    }

    public UUID getId() {
        return id;
    }

    public UUID getLessonId() {
        return lessonId;
    }

    public String getKind() {
        return kind;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public String getPayloadJson() {
        return payloadJson;
    }
}
