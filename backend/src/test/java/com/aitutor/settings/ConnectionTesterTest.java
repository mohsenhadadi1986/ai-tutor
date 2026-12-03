package com.aitutor.settings;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.http.HttpClient;
import java.time.Duration;

import com.aitutor.llm.LlmProperties;
import com.aitutor.tts.TtsProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class ConnectionTesterTest {

    private final ConnectionTester tester =
            new ConnectionTester(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build(), new ObjectMapper());

    @Test
    void redactsKeysFromErrorText() {
        String redacted = ConnectionTester.redact("Bearer sk-secret-1234 failed for sk-secret-1234", "sk-secret-1234");
        assertFalse(redacted.contains("sk-secret-1234"));
        assertTrue(redacted.contains("[redacted]"));
    }

    @Test
    void llmWithoutKeyDoesNotCallOut() {
        var result = tester.testLlm(new LlmProperties("", "https://api.openai.com/v1", "gpt-4o-mini", "auto"));
        assertFalse(result.ok());
        assertEquals("llm", result.service());
        assertTrue(result.message().toLowerCase().contains("no api key"));
    }

    @Test
    void ttsWithoutKeyUsesBrowser() {
        var result = tester.testTts(new TtsProperties("", "https://api.openai.com/v1", "tts-1", "nova", "auto"));
        assertTrue(result.ok());
        assertTrue(result.message().toLowerCase().contains("browser"));
    }
}
