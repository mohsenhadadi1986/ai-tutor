package com.aitutor.project;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class ProjectImporter {
    private static final Logger log = LoggerFactory.getLogger(ProjectImporter.class);

    private final RemoteZipClient zips;

    public ProjectImporter() {
        this(RemoteZipClient.http());
    }

    public ProjectImporter(RemoteZipClient zips) {
        this.zips = zips == null ? RemoteZipClient.http() : zips;
    }

    public StudentProject fromZip(byte[] zipBytes, String label) {
        ZipExtractor.Batch batch = ZipExtractor.read(zipBytes);
        return finish("zip", labelOf(label, "uploaded-project"), batch.files(), batch.skipped());
    }

    public StudentProject fromFiles(String label, List<ImportedFile> incoming) {
        List<ImportedFile> files = ingest(incoming == null ? List.of() : incoming);
        return finish("folder", labelOf(label, "folder"), files, Math.max(0, (incoming == null ? 0 : incoming.size()) - files.size()));
    }

    public StudentProject fromGitHub(String url) {
        GitHubProjectUrl.Repo repo = GitHubProjectUrl.parse(url);
        byte[] zip;
        try {
            zip = zips.fetch(repo.archiveUri(), ProjectFilter.MAX_ZIP_BYTES);
        } catch (ProjectImportException ex) {
            throw ex;
        } catch (IOException | InterruptedException ex) {
            if (ex instanceof InterruptedException) {
                Thread.currentThread().interrupt();
            }
            throw new ProjectImportException("Could not download that GitHub repository.");
        }
        ZipExtractor.Batch batch = ZipExtractor.read(zip);
        log.info("Imported GitHub project {} files={} skipped={}", repo.label(), batch.files().size(), batch.skipped());
        return finish("github", repo.label(), batch.files(), batch.skipped());
    }

    private StudentProject finish(String source, String label, List<ImportedFile> files, int skipped) {
        if (files.isEmpty()) {
            throw new ProjectImportException("No usable source files found.");
        }
        ProjectIndex index = ProjectIndexer.index(files, skipped);
        log.info("Imported project source={} files={} skipped={} languages={}", source, files.size(), skipped, index.languages());
        return new StudentProject(null, source, label, index, files);
    }

    static List<ImportedFile> ingest(List<ImportedFile> incoming) {
        List<ImportedFile> files = new ArrayList<>();
        int total = 0;
        for (ImportedFile raw : incoming) {
            if (raw == null) {
                continue;
            }
            String path = ProjectFilter.sanitizePath(raw.path());
            if (path.isEmpty() || ProjectFilter.ignored(path)) {
                continue;
            }
            String content = raw.content() == null ? "" : raw.content();
            byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
            if (bytes.length == 0 || bytes.length > ProjectFilter.MAX_FILE_BYTES || ProjectFilter.binary(bytes)) {
                continue;
            }
            if (total + bytes.length > ProjectFilter.MAX_TOTAL_BYTES) {
                throw new ProjectImportException("Project is too large.");
            }
            if (files.size() >= ProjectFilter.MAX_FILES) {
                break;
            }
            total += bytes.length;
            files.add(new ImportedFile(path, ProjectFilter.languageOf(path), content));
        }
        List<ZipExtractor.RawFile> raw = files.stream()
                .map(file -> new ZipExtractor.RawFile(file.path(), file.content()))
                .toList();
        return ZipExtractor.stripCommonRoot(raw);
    }

    private static String labelOf(String label, String fallback) {
        if (label == null || label.isBlank()) {
            return fallback;
        }
        String cleaned = label.replace('\\', '/').trim();
        int slash = cleaned.lastIndexOf('/');
        if (slash >= 0 && slash < cleaned.length() - 1) {
            cleaned = cleaned.substring(slash + 1);
        }
        cleaned = cleaned.replaceAll("[^A-Za-z0-9._-]+", "-");
        if (cleaned.endsWith(".zip")) {
            cleaned = cleaned.substring(0, cleaned.length() - 4);
        }
        return cleaned.isBlank() ? fallback : cleaned.substring(0, Math.min(80, cleaned.length()));
    }
}
