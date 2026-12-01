package com.aitutor.tts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class TtsControllerTest {

    @Autowired
    private TestRestTemplate http;

    @Test
    void statusReportsBrowserWhenNoKey() {
        ResponseEntity<JsonNode> response = http.getForEntity("/api/tts", JsonNode.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        JsonNode body = response.getBody();
        assertNotNull(body);
        assertEquals("browser", body.path("provider").asText());
        assertFalse(body.path("available").asBoolean());
        assertFalse(body.toString().contains("sk-"));
    }

    @Test
    void speakWithoutProviderIsUnavailable() {
        ResponseEntity<byte[]> response = http.postForEntity("/api/tts", Map.of("text", "hello"), byte[].class);
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, response.getStatusCode());
    }

    @Test
    void blankTextIsBadRequest() {
        ResponseEntity<byte[]> response = http.postForEntity("/api/tts", Map.of("text", "  "), byte[].class);
        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
    }
}
