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
    void completionContentReadsSseLessonJson() {
        ObjectMapper mapper = new ObjectMapper();
        String lesson = "[{\"id\":\"t1\",\"type\":\"say\",\"text\":\"ok\"}]";
        String sse = "data: {\"choices\":[{\"delta\":{\"content\":" + mapper.valueToTree(lesson) + "}}]}\n";
        assertEquals(lesson, ConnectionTester.completionContent(mapper, sse));
        String json = "{\"choices\":[{\"message\":{\"content\":" + mapper.valueToTree(lesson) + "}}]}";
        assertEquals(lesson, ConnectionTester.completionContent(mapper, json));
        assertEquals("{\"id\":\"ok\"}", ConnectionTester.completionContent(mapper, "{\"id\":\"ok\"}"));
    }

    @Test
    void ttsWithoutKeyUsesBrowser() {
        var result = tester.testTts(new TtsProperties("", "https://api.openai.com/v1", "tts-1", "nova", "auto"));
        assertTrue(result.ok());
        assertTrue(result.message().toLowerCase().contains("browser"));
    }
}
