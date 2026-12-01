package com.aitutor.project;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class ProjectFilterTest {

    @Test
    void rejectsTraversalAndAbsolutePaths() {
        assertEquals("", ProjectFilter.sanitizePath("../secret"));
        assertEquals("", ProjectFilter.sanitizePath("/etc/passwd"));
        assertEquals("", ProjectFilter.sanitizePath("C:/Windows/system.ini"));
        assertEquals("", ProjectFilter.sanitizePath("foo/../../etc/passwd"));
        assertEquals("src/Hello.java", ProjectFilter.sanitizePath("src/./Hello.java"));
        assertEquals("src/Hello.java", ProjectFilter.sanitizePath("src\\Hello.java"));
    }

    @Test
    void ignoresBuildDirsBinariesAndSecrets() {
        assertTrue(ProjectFilter.ignored("node_modules/leftpad/index.js"));
        assertTrue(ProjectFilter.ignored("backend/target/classes/A.class"));
        assertTrue(ProjectFilter.ignored("frontend/dist/main.js"));
        assertTrue(ProjectFilter.ignored("frontend/build/index.html"));
        assertTrue(ProjectFilter.ignored(".git/config"));
        assertTrue(ProjectFilter.ignored("logo.png"));
        assertTrue(ProjectFilter.ignored(".env"));
        assertTrue(ProjectFilter.ignored("certs/id_rsa"));
        assertFalse(ProjectFilter.ignored("src/main/java/Hello.java"));
        assertFalse(ProjectFilter.ignored("pom.xml"));
        assertFalse(ProjectFilter.ignored("frontend/package.json"));
    }

    @Test
    void detectsBinaryAndLanguages() {
        assertTrue(ProjectFilter.binary(new byte[] {0x00, 0x01}));
        assertFalse(ProjectFilter.binary("class Hello {}".getBytes()));
        assertEquals("java", ProjectFilter.languageOf("src/Hello.java"));
        assertEquals("typescript", ProjectFilter.languageOf("app.component.ts"));
        assertTrue(ProjectFilter.keyFile("backend/pom.xml"));
        assertTrue(ProjectFilter.keyFile("angular.json"));
    }
}
