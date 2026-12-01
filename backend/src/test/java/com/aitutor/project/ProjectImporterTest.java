package com.aitutor.project;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

class ProjectImporterTest {

    @Test
    void indexesFolderFilesAndSkipsIgnored() {
        ProjectImporter importer = new ProjectImporter((uri, max) -> new byte[0]);
        StudentProject project = importer.fromFiles(
                "my-app",
                List.of(
                        new ImportedFile("my-app/pom.xml", "", "<project/>"),
                        new ImportedFile(
                                "my-app/src/Hello.java", "", "class Hello { void greet() {} }"),
                        new ImportedFile("my-app/node_modules/x.js", "", "ignored"),
                        new ImportedFile("../secret.env", "", "nope")));
        assertEquals("my-app", project.label());
        assertEquals("folder", project.source());
        assertEquals(2, project.files().size());
        assertTrue(project.index().keyFiles().contains("pom.xml"));
        assertTrue(project.index().languages().contains("java"));
        assertTrue(project.index().outlines().stream().anyMatch(item -> "Hello".equals(item.name())));
    }

    @Test
    void fetchesPublicGitHubZipThroughTheClient() throws Exception {
        byte[] zip = ZipExtractorTest.zip(Map.of(
                "demo-main/src/App.java", "class App {}", "demo-main/package.json", "{\"name\":\"demo\"}"));
        ProjectImporter importer = new ProjectImporter((uri, max) -> {
            assertTrue(uri.toString().contains("octocat/demo"));
            assertTrue(max <= ProjectFilter.MAX_ZIP_BYTES);
            return zip;
        });
        StudentProject project = importer.fromGitHub("https://github.com/octocat/demo");
        assertEquals("github", project.source());
        assertEquals("octocat/demo", project.label());
        assertTrue(project.files().stream().anyMatch(file -> file.path().equals("src/App.java")));
    }

    @Test
    void rejectsNonGithubUrls() {
        ProjectImporter importer = new ProjectImporter((uri, max) -> new byte[0]);
        assertThrows(ProjectImportException.class, () -> importer.fromGitHub("https://evil.example/octocat/demo"));
        assertThrows(ProjectImportException.class, () -> importer.fromGitHub("https://github.com/octocat/demo.git?token=secret"));
    }
}
