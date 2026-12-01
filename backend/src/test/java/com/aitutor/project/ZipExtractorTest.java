package com.aitutor.project;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import org.junit.jupiter.api.Test;

class ZipExtractorTest {

    @Test
    void readsSourceFilesAndSkipsIgnoredAndTraversal() throws Exception {
        byte[] zip = zip(Map.of(
                "demo/src/Hello.java",
                "class Hello {}",
                "demo/node_modules/x.js",
                "ignored",
                "demo/target/A.class",
                "nope",
                "../secret.txt",
                "nope",
                "demo/pom.xml",
                "<project/>"));
        ZipExtractor.Batch batch = ZipExtractor.read(zip);
        assertEquals(2, batch.files().size());
        assertTrue(batch.files().stream().anyMatch(file -> file.path().equals("src/Hello.java")));
        assertTrue(batch.files().stream().anyMatch(file -> file.path().equals("pom.xml")));
        assertTrue(batch.skipped() >= 3);
        assertTrue(batch.files().stream().noneMatch(file -> file.path().contains("node_modules")));
        assertTrue(batch.files().stream().noneMatch(file -> file.path().contains("secret")));
    }

    @Test
    void capsFileCount() throws Exception {
        java.util.LinkedHashMap<String, String> files = new java.util.LinkedHashMap<>();
        for (int i = 0; i < ProjectFilter.MAX_FILES + 5; i++) {
            files.put("src/F" + i + ".java", "class F" + i + " {}");
        }
        ZipExtractor.Batch batch = ZipExtractor.read(zip(files));
        assertEquals(ProjectFilter.MAX_FILES, batch.files().size());
        assertTrue(batch.skipped() >= 5);
    }

    @Test
    void skipsHugeEntriesAndRejectsHugeZip() {
        byte[] huge = new byte[ProjectFilter.MAX_ZIP_BYTES + 8];
        assertThrows(ProjectImportException.class, () -> ZipExtractor.read(huge));
    }

    @Test
    void emptyUsableFilesFails() throws Exception {
        byte[] zip = zip(Map.of("node_modules/a.js", "x", "logo.png", "not-really-png"));
        ProjectImportException ex = assertThrows(ProjectImportException.class, () -> ZipExtractor.read(zip));
        assertTrue(ex.getMessage().toLowerCase().contains("no usable"));
    }

    static byte[] zip(Map<String, String> files) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            for (var entry : files.entrySet()) {
                zip.putNextEntry(new ZipEntry(entry.getKey()));
                zip.write(entry.getValue().getBytes(StandardCharsets.UTF_8));
                zip.closeEntry();
            }
        }
        return out.toByteArray();
    }
}
