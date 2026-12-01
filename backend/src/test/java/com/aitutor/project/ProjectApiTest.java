package com.aitutor.project;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.aitutor.api.ProjectController.ProjectResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ProjectApiTest {

    @Autowired
    private TestRestTemplate http;

    @Autowired
    private ProjectStore store;

    @Test
    void uploadsAZipAndReturnsAnIndex() throws Exception {
        byte[] zip = ZipExtractorTest.zip(Map.of(
                "demo/src/Hello.java",
                "class Hello { void greet() {} }",
                "demo/pom.xml",
                "<project/>",
                "demo/node_modules/x.js",
                "ignored"));
        ByteArrayResource resource = new ByteArrayResource(zip) {
            @Override
            public String getFilename() {
                return "demo.zip";
            }
        };
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", resource);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        ResponseEntity<ProjectResponse> response =
                http.postForEntity("/api/projects", new HttpEntity<>(body, headers), ProjectResponse.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        ProjectResponse project = response.getBody();
        assertEquals("zip", project.source());
        assertEquals("demo", project.label());
        assertTrue(project.files().stream().anyMatch(file -> file.path().equals("src/Hello.java")));
        assertTrue(project.index().keyFiles().contains("pom.xml"));
        assertTrue(project.index().languages().contains("java"));
        assertTrue(store.get(project.id()).isPresent());
    }

    @Test
    void importsFolderJson() {
        Map<String, Object> payload = Map.of(
                "source",
                "folder",
                "label",
                "shop",
                "files",
                List.of(
                        Map.of("path", "shop/src/Cart.java", "content", "class Cart {}"),
                        Map.of("path", "shop/pom.xml", "content", "<project/>"),
                        Map.of("path", "shop/node_modules/x.js", "content", "ignored")));
        ResponseEntity<ProjectResponse> response = http.postForEntity("/api/projects", payload, ProjectResponse.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals(2, response.getBody().files().size());
        assertTrue(response.getBody().files().stream().anyMatch(file -> file.path().equals("src/Cart.java")));
    }

    @Test
    void rejectsPathTraversalInFolderJson() {
        Map<String, Object> payload = Map.of(
                "source",
                "folder",
                "files",
                List.of(Map.of("path", "../etc/passwd", "content", "root")));
        ResponseEntity<String> response = http.postForEntity("/api/projects", payload, String.class);
        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        assertTrue(response.getBody().toLowerCase().contains("no usable"));
    }

    @Test
    void getUnknownProjectIs404() {
        assertEquals(
                HttpStatus.NOT_FOUND,
                http.getForEntity("/api/projects/" + UUID.randomUUID(), Void.class).getStatusCode());
    }
}
