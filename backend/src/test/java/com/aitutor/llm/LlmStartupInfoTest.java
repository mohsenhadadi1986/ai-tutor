package com.aitutor.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class LlmStartupInfoTest {

    @Test
    void logsProviderHostAndModelNeverTheKey() {
        LlmProperties properties =
                new LlmProperties("sk-or-v1-secret-key", "https://openrouter.ai/api/v1", "anthropic/claude-sonnet-4", "auto");
        String line = LlmStartupInfo.message(properties, "openai-compatible");
        assertEquals(
                "LLM provider=openai-compatible baseUrlHost=openrouter.ai model=anthropic/claude-sonnet-4",
                line);
        assertFalse(line.contains("sk-or-v1-secret-key"));
        assertFalse(line.contains("secret"));
        assertTrue(LlmStartupInfo.host("https://api.openai.com/v1").equals("api.openai.com"));
    }

    @Test
    void treatsAMissingHostAsNone() {
        assertEquals("(none)", LlmStartupInfo.host("not-a-url"));
        assertEquals("(none)", LlmStartupInfo.host(""));
    }
}
