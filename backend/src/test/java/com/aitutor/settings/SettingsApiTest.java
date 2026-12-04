package com.aitutor.settings;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import com.aitutor.llm.LlmProvider;
import com.fasterxml.jackson.databind.JsonNode;
import com.sun.net.httpserver.HttpServer;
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
            "tutor.admin.max-failed-attempts=5",
            "tutor.settings.encryption-key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
            "tutor.llm.api-key=env-llm-key-XXXX",
            "tutor.llm.model=env-model",
            "tutor.llm.provider=mock"
        })
class SettingsApiTest {

    private static final String SECRET = "super-secret-key-9876";

    @Autowired
    private TestRestTemplate http;

    @Autowired
    private AppSettingRepository repository;

    @Autowired
    private RuntimeSettings runtime;

    @Autowired
    private AuthRateLimiter limiter;

    @Autowired
    private LlmProvider llm;

    @AfterEach
    void clean() {
        repository.deleteAll();
        runtime.reload();
        limiter.reset();
    }

    @Test
    void getMasksSecretsAndPrefersDatabaseOverEnv() {
        ResponseEntity<JsonNode> before = exchange(HttpMethod.GET, "/api/admin/settings", null, JsonNode.class);
        assertEquals(HttpStatus.OK, before.getStatusCode());
        JsonNode body = before.getBody();
        assertNotNull(body);
        assertTrue(body.path("encryptionReady").asBoolean());
        JsonNode llmKey = field(body, "LLM_API_KEY");
        assertEquals("environment", llmKey.path("source").asText());
        assertEquals("••••XXXX", llmKey.path("maskedValue").asText());
        assertTrue(llmKey.path("secret").asBoolean());
        assertTrue(llmKey.path("value").isNull() || llmKey.path("value").asText("").isEmpty());
        assertFalse(body.toString().contains("env-llm-key-XXXX"));
        assertEquals("env-model", field(body, "LLM_MODEL").path("value").asText());

        ResponseEntity<JsonNode> saved = exchange(
                HttpMethod.PUT,
                "/api/admin/settings",
                Map.of("values", Map.of("LLM_API_KEY", SECRET, "LLM_MODEL", "db-model", "LLM_PROVIDER", "auto")),
                JsonNode.class);
        assertEquals(HttpStatus.OK, saved.getStatusCode());
        JsonNode after = saved.getBody();
        assertNotNull(after);
        assertFalse(after.toString().contains(SECRET));
        JsonNode storedKey = field(after, "LLM_API_KEY");
        assertEquals("database", storedKey.path("source").asText());
        assertEquals("••••9876", storedKey.path("maskedValue").asText());
        assertEquals("db-model", field(after, "LLM_MODEL").path("value").asText());
        assertEquals("database", field(after, "LLM_MODEL").path("source").asText());

        AppSettingEntity row = repository.findById("LLM_API_KEY").orElseThrow();
        assertNotNull(row.getCiphertext());
        assertNotEquals(SECRET, row.getCiphertext());
        assertTrue(row.getPlaintext() == null || row.getPlaintext().isBlank());
        assertEquals(
                SECRET,
                SettingsCrypto.decrypt(
                        row.getCiphertext(),
                        SettingsCrypto.decodeKey("MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=")));
        assertEquals("db-model", runtime.llm().model());
        assertEquals(SECRET, runtime.llm().apiKey());
        assertEquals("openai-compatible", llm.id());
    }

    @Test
    void blankSecretLeavesTheStoredValue() {
        exchange(
                HttpMethod.PUT,
                "/api/admin/settings",
                Map.of("values", Map.of("LLM_API_KEY", SECRET)),
                JsonNode.class);
        ResponseEntity<JsonNode> kept = exchange(
                HttpMethod.PUT,
                "/api/admin/settings",
                Map.of("values", Map.of("LLM_API_KEY", "")),
                JsonNode.class);
        assertEquals("••••9876", field(kept.getBody(), "LLM_API_KEY").path("maskedValue").asText());
        exchange(
                HttpMethod.PUT,
                "/api/admin/settings",
                Map.of("clear", List.of("LLM_API_KEY")),
                JsonNode.class);
        assertEquals("environment", field(getSettings(), "LLM_API_KEY").path("source").asText());
        assertEquals("mock", llm.id());
    }

    @Test
    void testConnectionUsesOverrideWithoutPersistingTheKey() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        AtomicInteger hits = new AtomicInteger();
        server.createContext("/v1/chat/completions", exchange -> {
            hits.incrementAndGet();
            exchange.getRequestBody().readAllBytes();
            String lesson =
                    "[{\"id\":\"t1\",\"type\":\"say\",\"text\":\"ok\"},{\"id\":\"t2\",\"type\":\"board_write\",\"mode\":\"text\",\"content\":\"Energy scale\"}]";
            String sse =
                    "data: {\"choices\":[{\"delta\":{\"content\":"
                            + new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(lesson)
                            + "}}]}\n\ndata: [DONE]\n";
            byte[] ok = sse.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "text/event-stream");
            exchange.sendResponseHeaders(200, ok.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(ok);
            }
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort() + "/v1";
            ResponseEntity<JsonNode> response = exchange(
                    HttpMethod.POST,
                    "/api/admin/settings/test",
                    Map.of(
                            "service",
                            "llm",
                            "values",
                            Map.of("LLM_BASE_URL", base, "LLM_API_KEY", "sk-test-key-aaaa", "LLM_PROVIDER", "auto")),
                    JsonNode.class);
            assertEquals(HttpStatus.OK, response.getStatusCode());
            JsonNode body = response.getBody();
            assertNotNull(body);
            assertTrue(body.path("ok").asBoolean());
            assertEquals("llm", body.path("service").asText());
            assertTrue(body.path("latencyMs").asLong() >= 0);
            assertTrue(body.path("message").asText().toLowerCase().contains("valid"));
            assertFalse(body.toString().contains("sk-test-key-aaaa"));
            assertEquals(1, hits.get());
            assertTrue(repository.findById("LLM_API_KEY").isEmpty());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void testLlmRejectsAPingThatIsNotALesson() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/chat/completions", exchange -> {
            exchange.getRequestBody().readAllBytes();
            byte[] ok = "{\"id\":\"ok\"}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, ok.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(ok);
            }
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort() + "/v1";
            ResponseEntity<JsonNode> response = exchange(
                    HttpMethod.POST,
                    "/api/admin/settings/test",
                    Map.of(
                            "service",
                            "llm",
                            "values",
                            Map.of("LLM_BASE_URL", base, "LLM_API_KEY", "sk-test-key-aaaa", "LLM_PROVIDER", "auto")),
                    JsonNode.class);
            assertEquals(HttpStatus.OK, response.getStatusCode());
            JsonNode body = response.getBody();
            assertNotNull(body);
            assertFalse(body.path("ok").asBoolean());
            assertEquals("invalid_format", body.path("code").asText());
            assertEquals("Model returned invalid lesson format", body.path("message").asText());
            assertFalse(body.toString().contains("sk-test-key-aaaa"));
        } finally {
            server.stop(0);
        }
    }

    @Test
    void testConnectionRedactsKeyOnHttpError() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/chat/completions", exchange -> {
            exchange.getRequestBody().readAllBytes();
            byte[] err = "invalid Bearer sk-test-key-aaaa".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(401, err.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(err);
            }
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort() + "/v1";
            ResponseEntity<JsonNode> response = exchange(
                    HttpMethod.POST,
                    "/api/admin/settings/test",
                    Map.of(
                            "service",
                            "llm",
                            "values",
                            Map.of("LLM_BASE_URL", base, "LLM_API_KEY", "sk-test-key-aaaa", "LLM_PROVIDER", "auto")),
                    JsonNode.class);
            assertEquals(HttpStatus.OK, response.getStatusCode());
            String text = response.getBody().toString();
            assertFalse(response.getBody().path("ok").asBoolean());
            assertEquals("invalid_key", response.getBody().path("code").asText());
            assertEquals("Invalid API key", response.getBody().path("message").asText());
            assertFalse(text.contains("sk-test-key-aaaa"));
        } finally {
            server.stop(0);
        }
    }

    @Test
    void groupsCoverLlmVoiceAndOtherWithoutInfraKeys() {
        JsonNode body = getSettings();
        assertEquals("llm", body.path("groups").path(0).path("id").asText());
        assertEquals("voice", body.path("groups").path(1).path("id").asText());
        assertEquals("other", body.path("groups").path(2).path("id").asText());
        String json = body.toString();
        assertFalse(json.contains("ADMIN_TOKEN"));
        assertFalse(json.contains("SETTINGS_ENCRYPTION_KEY"));
        assertFalse(json.contains("DB_URL"));
        assertFalse(json.contains("DB_PASSWORD"));
        assertNotNull(field(body, "TTS_API_KEY"));
        assertNotNull(field(body, "STT_API_KEY"));
    }

    @Test
    void rejectsUnknownSettings() {
        ResponseEntity<JsonNode> response = exchange(
                HttpMethod.PUT,
                "/api/admin/settings",
                Map.of("values", Map.of("ADMIN_TOKEN", "nope")),
                JsonNode.class);
        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        assertFalse(response.getBody().toString().contains("nope"));
    }

    private JsonNode getSettings() {
        ResponseEntity<JsonNode> response = exchange(HttpMethod.GET, "/api/admin/settings", null, JsonNode.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        return response.getBody();
    }

    private JsonNode field(JsonNode snapshot, String key) {
        for (JsonNode group : snapshot.path("groups")) {
            for (JsonNode field : group.path("fields")) {
                if (key.equals(field.path("key").asText())) {
                    return field;
                }
            }
        }
        throw new AssertionError("missing field " + key);
    }

    private <T> ResponseEntity<T> exchange(HttpMethod method, String url, Object body, Class<T> type) {
        HttpHeaders headers = new HttpHeaders();
        headers.add("X-Admin-Token", "test-admin-token");
        return http.exchange(url, method, new HttpEntity<>(body, headers), type);
    }
}
