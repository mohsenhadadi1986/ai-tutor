package com.aitutor.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class LlmErrorsTest {

    @Test
    void mapsHttpStatusesToTypedMessages() {
        assertEquals(LlmErrors.INVALID_KEY, LlmErrors.fromHttp(401, "Unauthorized", "sk-secret").code());
        assertEquals(LlmErrors.MSG_INVALID_KEY, LlmErrors.fromHttp(401, "Unauthorized", "sk-secret").getMessage());
        assertEquals(LlmErrors.INSUFFICIENT_CREDIT, LlmErrors.fromHttp(402, "Payment required", null).code());
        assertEquals(LlmErrors.MSG_CREDIT, LlmErrors.fromHttp(402, "{}", null).getMessage());
        assertEquals(LlmErrors.MODEL_UNAVAILABLE, LlmErrors.fromHttp(404, "model not found", null).code());
        assertEquals(LlmErrors.MSG_MODEL, LlmErrors.fromHttp(404, "no such model", null).getMessage());
        assertEquals(LlmErrors.TIMEOUT, LlmErrors.fromHttp(408, "timed out", null).code());
        assertEquals(LlmErrors.RATE_LIMIT, LlmErrors.fromHttp(429, "free-models-per-day", null).code());
        assertEquals(LlmErrors.MSG_RATE, LlmErrors.fromHttp(429, "quota", null).getMessage());
        assertEquals(LlmErrors.MODEL_UNAVAILABLE, LlmErrors.fromHttp(500, "upstream", null).code());
        assertEquals(LlmErrors.MODERATION, LlmErrors.fromHttp(400, "flagged by moderation", null).code());
    }

    @Test
    void neverLeaksApiKeys() {
        LlmException error = LlmErrors.fromHttp(401, "invalid Bearer sk-secret-1234", "sk-secret-1234");
        assertFalse(error.getMessage().contains("sk-secret"));
        assertFalse(LlmErrors.redact("Bearer sk-secret-1234", "sk-secret-1234").contains("sk-secret-1234"));
        assertTrue(LlmErrors.redact("Bearer sk-secret-1234", "sk-secret-1234").contains("[redacted]"));
    }
}
