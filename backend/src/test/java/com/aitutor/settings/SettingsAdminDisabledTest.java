package com.aitutor.settings;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"tutor.admin.token=", "tutor.settings.encryption-key="})
class SettingsAdminDisabledTest {

    @Autowired
    private TestRestTemplate http;

    @Test
    void returnsServiceUnavailableWhenAdminTokenIsUnset() {
        ResponseEntity<JsonNode> response = http.getForEntity("/api/admin/settings", JsonNode.class);
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, response.getStatusCode());
        assertTrue(response.getBody().path("error").asText().contains("ADMIN_TOKEN"));
    }
}
