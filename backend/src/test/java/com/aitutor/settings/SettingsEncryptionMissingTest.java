package com.aitutor.settings;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "tutor.admin.token=test-admin-token",
            "tutor.settings.encryption-key="
        })
class SettingsEncryptionMissingTest {

    @Autowired
    private TestRestTemplate http;

    @Autowired
    private AppSettingRepository repository;

    @Autowired
    private RuntimeSettings runtime;

    @AfterEach
    void clean() {
        repository.deleteAll();
        runtime.reload();
    }

    @Test
    void refusesSecretsAndExplainsHowToGenerateTheKey() {
        HttpHeaders headers = new HttpHeaders();
        headers.add("X-Admin-Token", "test-admin-token");
        ResponseEntity<JsonNode> get =
                http.exchange("/api/admin/settings", HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class);
        assertEquals(HttpStatus.OK, get.getStatusCode());
        assertFalse(get.getBody().path("encryptionReady").asBoolean());
        assertTrue(get.getBody().path("encryptionMessage").asText().contains("openssl rand -base64 32"));

        ResponseEntity<JsonNode> put = http.exchange(
                "/api/admin/settings",
                HttpMethod.PUT,
                new HttpEntity<>(Map.of("values", Map.of("LLM_API_KEY", "sk-must-not-save")), headers),
                JsonNode.class);
        assertEquals(HttpStatus.BAD_REQUEST, put.getStatusCode());
        assertTrue(put.getBody().path("error").asText().contains("SETTINGS_ENCRYPTION_KEY"));
        assertTrue(put.getBody().path("error").asText().contains("openssl rand -base64 32"));
        assertFalse(put.getBody().toString().contains("sk-must-not-save"));
        assertTrue(repository.findById("LLM_API_KEY").isEmpty());
    }

    @Test
    void stillSavesNonSecretsWithoutAnEncryptionKey() {
        HttpHeaders headers = new HttpHeaders();
        headers.add("X-Admin-Token", "test-admin-token");
        ResponseEntity<JsonNode> put = http.exchange(
                "/api/admin/settings",
                HttpMethod.PUT,
                new HttpEntity<>(Map.of("values", Map.of("LLM_MODEL", "stored-model")), headers),
                JsonNode.class);
        assertEquals(HttpStatus.OK, put.getStatusCode());
        assertEquals("stored-model", runtime.llm().model());
    }
}
