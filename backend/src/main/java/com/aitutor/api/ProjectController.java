package com.aitutor.api;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.aitutor.project.ImportedFile;
import com.aitutor.project.ProjectImportException;
import com.aitutor.project.ProjectImporter;
import com.aitutor.project.ProjectIndex;
import com.aitutor.project.ProjectStore;
import com.aitutor.project.StudentProject;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/projects")
public class ProjectController {
    private final ProjectImporter importer;
    private final ProjectStore store;

    public ProjectController(ProjectImporter importer, ProjectStore store) {
        this.importer = importer;
        this.store = store;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ProjectResponse uploadZip(@RequestParam("file") MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Zip is empty.");
        }
        try {
            return toResponse(store.save(importer.fromZip(file.getBytes(), file.getOriginalFilename())));
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Could not read that zip file.");
        }
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ProjectResponse importJson(@RequestBody ImportRequest request) {
        if (request == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No usable source files found.");
        }
        String source = request.source() == null ? "" : request.source().trim().toLowerCase();
        if ("github".equals(source) || (request.url() != null && !request.url().isBlank())) {
            return toResponse(store.save(importer.fromGitHub(request.url())));
        }
        List<ImportedFile> files = new ArrayList<>();
        if (request.files() != null) {
            for (FileIn item : request.files()) {
                if (item == null || item.path() == null) {
                    continue;
                }
                files.add(new ImportedFile(item.path(), "", item.content() == null ? "" : item.content()));
            }
        }
        return toResponse(store.save(importer.fromFiles(request.label(), files)));
    }

    @GetMapping("/{id}")
    public ProjectResponse get(@PathVariable UUID id) {
        return store.get(id)
                .map(ProjectController::toResponse)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @ExceptionHandler(ProjectImportException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ErrorBody onImport(ProjectImportException ex) {
        return new ErrorBody(ex.getMessage());
    }

    private static ProjectResponse toResponse(StudentProject project) {
        List<FileOut> files = project.files().stream()
                .map(file -> new FileOut(file.path(), file.language(), file.content()))
                .toList();
        return new ProjectResponse(project.id(), project.source(), project.label(), project.index(), files);
    }

    public record ImportRequest(String source, String url, String label, List<FileIn> files) {}

    public record FileIn(String path, String content) {}

    public record FileOut(String path, String language, String content) {}

    public record ProjectResponse(UUID id, String source, String label, ProjectIndex index, List<FileOut> files) {}

    public record ErrorBody(String message) {}
}
