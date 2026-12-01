package com.aitutor.persist;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "lesson_session")
public class LessonSessionEntity {
    @Id
    private UUID id;

    @Column(nullable = false)
    private String topic;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "files_json", nullable = false, columnDefinition = "TEXT")
    private String filesJson = "[]";

    @Column(name = "project_id")
    private UUID projectId;

    protected LessonSessionEntity() {}

    public LessonSessionEntity(UUID id, String topic, Instant createdAt) {
        this.id = id;
        this.topic = topic;
        this.createdAt = createdAt;
        this.filesJson = "[]";
    }

    public UUID getId() {
        return id;
    }

    public String getTopic() {
        return topic;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public String getFilesJson() {
        return filesJson;
    }

    public void setFilesJson(String filesJson) {
        this.filesJson = filesJson == null || filesJson.isBlank() ? "[]" : filesJson;
    }

    public UUID getProjectId() {
        return projectId;
    }

    public void setProjectId(UUID projectId) {
        this.projectId = projectId;
    }
}
