package com.aitutor.project;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "imported_project")
public class ImportedProjectEntity {
    @Id
    private UUID id;

    @Column(nullable = false)
    private String source;

    @Column(nullable = false)
    private String label;

    @Column(name = "files_json", nullable = false, columnDefinition = "TEXT")
    private String filesJson;

    @Column(name = "index_json", nullable = false, columnDefinition = "TEXT")
    private String indexJson;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected ImportedProjectEntity() {}

    public ImportedProjectEntity(
            UUID id, String source, String label, String filesJson, String indexJson, Instant createdAt) {
        this.id = id;
        this.source = source;
        this.label = label;
        this.filesJson = filesJson;
        this.indexJson = indexJson;
        this.createdAt = createdAt;
    }

    public UUID getId() {
        return id;
    }

    public String getSource() {
        return source;
    }

    public String getLabel() {
        return label;
    }

    public String getFilesJson() {
        return filesJson;
    }

    public String getIndexJson() {
        return indexJson;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
