package com.aitutor.project;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectStore {
    private static final TypeReference<List<ImportedFile>> FILES = new TypeReference<>() {};

    private final ImportedProjectRepository projects;
    private final ObjectMapper mapper;

    public ProjectStore(ImportedProjectRepository projects, ObjectMapper mapper) {
        this.projects = projects;
        this.mapper = mapper;
    }

    @Transactional
    public StudentProject save(StudentProject project) {
        UUID id = project.id() == null ? UUID.randomUUID() : project.id();
        ImportedProjectEntity row = new ImportedProjectEntity(
                id,
                project.source(),
                project.label(),
                write(project.files()),
                write(project.index()),
                Instant.now());
        projects.save(row);
        return new StudentProject(id, project.source(), project.label(), project.index(), project.files());
    }

    @Transactional(readOnly = true)
    public Optional<StudentProject> get(UUID id) {
        if (id == null) {
            return Optional.empty();
        }
        return projects.findById(id).map(this::toProject);
    }

    private StudentProject toProject(ImportedProjectEntity row) {
        List<ImportedFile> files = readFiles(row.getFilesJson());
        ProjectIndex index;
        try {
            index = mapper.readValue(row.getIndexJson(), ProjectIndex.class);
        } catch (IOException ex) {
            index = ProjectIndexer.index(files, 0);
        }
        return new StudentProject(row.getId(), row.getSource(), row.getLabel(), index, files);
    }

    private List<ImportedFile> readFiles(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            List<ImportedFile> files = mapper.readValue(json, FILES);
            return files == null ? List.of() : List.copyOf(files);
        } catch (IOException ex) {
            return List.of();
        }
    }

    private String write(Object value) {
        try {
            return mapper.writeValueAsString(value);
        } catch (IOException ex) {
            throw new IllegalStateException("Could not serialize project data", ex);
        }
    }
}
