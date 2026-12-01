package com.aitutor.project;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Reads a zip in memory. Path-traversal safe. Never writes to disk or executes files. */
public final class ZipExtractor {
    private ZipExtractor() {}

    public static Batch read(byte[] zipBytes) {
        if (zipBytes == null || zipBytes.length == 0) {
            throw new ProjectImportException("Zip is empty.");
        }
        if (zipBytes.length > ProjectFilter.MAX_ZIP_BYTES) {
            throw new ProjectImportException("Zip is too large.");
        }
        List<RawFile> raw = new ArrayList<>();
        int skipped = 0;
        int total = 0;
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(zipBytes))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if (entry.isDirectory()) {
                    continue;
                }
                String path = ProjectFilter.sanitizePath(entry.getName());
                if (path.isEmpty() || ProjectFilter.ignored(path)) {
                    skipped++;
                    drain(zip);
                    continue;
                }
                byte[] data = readCapped(zip, ProjectFilter.MAX_ENTRY_UNCOMPRESSED);
                if (data == null) {
                    skipped++;
                    continue;
                }
                if (data.length > ProjectFilter.MAX_FILE_BYTES || ProjectFilter.binary(data)) {
                    skipped++;
                    continue;
                }
                if (raw.size() >= ProjectFilter.MAX_FILES) {
                    skipped++;
                    continue;
                }
                if (total + data.length > ProjectFilter.MAX_TOTAL_BYTES) {
                    throw new ProjectImportException("Project is too large.");
                }
                total += data.length;
                raw.add(new RawFile(path, new String(data, StandardCharsets.UTF_8)));
            }
        } catch (ProjectImportException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new ProjectImportException("Could not read that zip file.", ex);
        }
        List<ImportedFile> files = stripCommonRoot(raw);
        if (files.isEmpty()) {
            throw new ProjectImportException("No usable source files found.");
        }
        return new Batch(files, skipped);
    }

    public record Batch(List<ImportedFile> files, int skipped) {}

    static List<ImportedFile> stripCommonRoot(List<RawFile> raw) {
        String prefix = commonRoot(raw.stream().map(RawFile::path).toList());
        List<ImportedFile> files = new ArrayList<>();
        for (RawFile file : raw) {
            String path = prefix.isEmpty() ? file.path() : file.path().substring(prefix.length());
            files.add(new ImportedFile(path, ProjectFilter.languageOf(path), file.content()));
        }
        return files;
    }

    static String commonRoot(List<String> paths) {
        if (paths == null || paths.size() < 2) {
            return "";
        }
        String first = paths.getFirst();
        int slash = first.indexOf('/');
        if (slash <= 0) {
            return "";
        }
        String root = first.substring(0, slash + 1);
        for (String path : paths) {
            if (!path.startsWith(root) || path.equals(root.substring(0, root.length() - 1))) {
                return "";
            }
        }
        return root;
    }

    private static byte[] readCapped(ZipInputStream zip, int max) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        int total = 0;
        while ((n = zip.read(buf)) >= 0) {
            total += n;
            if (total > max) {
                drain(zip);
                return null;
            }
            out.write(buf, 0, n);
        }
        return out.toByteArray();
    }

    private static void drain(ZipInputStream zip) throws IOException {
        byte[] buf = new byte[8192];
        while (zip.read(buf) >= 0) {
            // discard
        }
    }

    record RawFile(String path, String content) {}
}
