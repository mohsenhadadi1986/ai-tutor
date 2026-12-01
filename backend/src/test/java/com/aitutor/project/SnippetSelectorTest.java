package com.aitutor.project;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

class SnippetSelectorTest {

    @Test
    void prefersMatchingSourceOverNoise() {
        ImportedFile readme = new ImportedFile("README.md", "markdown", "hello world");
        ImportedFile pom = new ImportedFile("pom.xml", "xml", "<project><artifactId>demo</artifactId></project>");
        ImportedFile controller = new ImportedFile(
                "src/main/java/com/demo/GreetingController.java",
                "java",
                "class GreetingController { Greeting hello() { return new Greeting(\"hi\"); } }");
        ImportedFile css = new ImportedFile("src/styles.css", "css", "body { color: red }");
        StudentProject project = project(List.of(readme, pom, controller, css));

        List<ImportedFile> picked = SnippetSelector.select(project, "explain GreetingController");
        assertEquals("src/main/java/com/demo/GreetingController.java", picked.getFirst().path());
        assertTrue(picked.stream().anyMatch(file -> file.path().equals("pom.xml")));
        int chars = picked.stream().mapToInt(file -> file.content().length()).sum();
        assertTrue(chars <= SnippetSelector.DEFAULT_BUDGET);
    }

    @Test
    void clipsLongFilesAroundTheQuery() {
        String body = "class A {}\n".repeat(400) + "class TargetService {}\n" + "class Z {}\n".repeat(400);
        ImportedFile file = new ImportedFile("Huge.java", "java", body);
        List<ImportedFile> picked = SnippetSelector.select(project(List.of(file)), "TargetService", 400);
        assertEquals(1, picked.size());
        assertTrue(picked.getFirst().content().contains("TargetService"));
        assertTrue(picked.getFirst().content().length() <= 450);
    }

    private static StudentProject project(List<ImportedFile> files) {
        ProjectIndex index = ProjectIndexer.index(files, 0);
        return new StudentProject(UUID.randomUUID(), "folder", "demo", index, files);
    }
}
