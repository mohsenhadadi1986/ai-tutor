package com.aitutor.project;

import java.util.List;
import java.util.UUID;

public record StudentProject(UUID id, String source, String label, ProjectIndex index, List<ImportedFile> files) {
    public static StudentProject empty() {
        return new StudentProject(null, "", "", new ProjectIndex(List.of(), List.of(), List.of(), List.of(), 0, 0), List.of());
    }

    public boolean present() {
        return id != null && files != null && !files.isEmpty();
    }
}
