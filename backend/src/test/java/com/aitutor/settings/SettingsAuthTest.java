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
            "tutor.admin.max-failed-attempts=3",
            "tutor.settings.encryption-key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
        })
class SettingsAuthTest {

    @Autowired
    private TestRestTemplate http;

    @Autowired
    private AuthRateLimiter limiter;

    @AfterEach
    void clean() {
        limiter.reset();
    }

    @Test
    void missingAndWrongTokensAreUnauthorized() {
        ResponseEntity<JsonNode> missing = http.getForEntity("/api/admin/settings", JsonNode.class);
        assertEquals(HttpStatus.UNAUTHORIZED, missing.getStatusCode());
        assertFalse(missing.getBody().toString().contains("test-admin-token"));

        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth("wrong-token");
        ResponseEntity<JsonNode> wrong =
                http.exchange("/api/admin/settings", HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class);
        assertEquals(HttpStatus.UNAUTHORIZED, wrong.getStatusCode());
        assertEquals("Unauthorized", wrong.getBody().path("error").asText());
    }

    @Test
    void rateLimitsFailedAttempts() {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth("wrong-token");
        HttpEntity<Void> entity = new HttpEntity<>(headers);
        for (int i = 0; i < 3; i++) {
            ResponseEntity<JsonNode> response =
                    http.exchange("/api/admin/settings", HttpMethod.GET, entity, JsonNode.class);
            assertEquals(HttpStatus.UNAUTHORIZED, response.getStatusCode());
        }
        ResponseEntity<JsonNode> blocked =
                http.exchange("/api/admin/settings", HttpMethod.GET, entity, JsonNode.class);
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, blocked.getStatusCode());
        assertTrue(blocked.getBody().path("error").asText().toLowerCase().contains("try again"));

        HttpHeaders good = new HttpHeaders();
        good.setBearerAuth("test-admin-token");
        ResponseEntity<JsonNode> stillBlocked =
                http.exchange("/api/admin/settings", HttpMethod.GET, new HttpEntity<>(good), JsonNode.class);
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, stillBlocked.getStatusCode());
    }

    @Test
    void acceptsXAdminTokenHeader() {
        HttpHeaders headers = new HttpHeaders();
        headers.add("X-Admin-Token", "test-admin-token");
        ResponseEntity<JsonNode> response =
                http.exchange("/api/admin/settings", HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertTrue(response.getBody().path("encryptionReady").asBoolean());
    }

    @Test
    void xAdminTokenWorksAlongsideBasicAuthorization() {
        HttpHeaders headers = new HttpHeaders();
        headers.add("Authorization", "Basic dXNlcjpwYXNz");
        headers.add("X-Admin-Token", "test-admin-token");
        ResponseEntity<JsonNode> response =
                http.exchange("/api/admin/settings", HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertTrue(response.getBody().path("encryptionReady").asBoolean());
    }

    @Test
    void bearerAuthorizationRemainsAFallback() {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth("test-admin-token");
        ResponseEntity<JsonNode> response =
                http.exchange("/api/admin/settings", HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
    }

    @Test
    void putBodyIsNotLoggedAsSuccessWithoutAuth() {
        ResponseEntity<JsonNode> response = http.exchange(
                "/api/admin/settings",
                HttpMethod.PUT,
                new HttpEntity<>(Map.of("values", Map.of("LLM_API_KEY", "sk-should-not-leak"))),
                JsonNode.class);
        assertEquals(HttpStatus.UNAUTHORIZED, response.getStatusCode());
        assertFalse(response.getBody().toString().contains("sk-should-not-leak"));
    }
}
