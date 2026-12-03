package com.aitutor.settings;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;

import com.aitutor.llm.LlmProperties;
import com.aitutor.tts.TtsProperties;
import org.junit.jupiter.api.Test;

class SettingsResolverTest {

    @Test
    void databaseOverridesEnvironment() {
        LlmProperties env = new LlmProperties("env-key-xxxx", "https://env.example/v1", "env-model", "mock");
        LlmProperties resolved = SettingsResolver.llm(
                env,
                Map.of(
                        "LLM_API_KEY",
                        "db-key-zzzz",
                        "LLM_MODEL",
                        "db-model",
                        "LLM_PROVIDER",
                        "auto"));
        assertEquals("db-key-zzzz", resolved.apiKey());
        assertEquals("https://env.example/v1", resolved.baseUrl());
        assertEquals("db-model", resolved.model());
        assertEquals("auto", resolved.provider());
        assertEquals("database", SettingsResolver.source(Map.of("LLM_API_KEY", "db-key-zzzz"), SettingKey.LLM_API_KEY, "env-key-xxxx"));
        assertEquals("environment", SettingsResolver.source(Map.of(), SettingKey.LLM_BASE_URL, "https://env.example/v1"));
    }

    @Test
    void blankDatabaseFallsBackToEnv() {
        LlmProperties env = new LlmProperties("env-key-xxxx", "https://api.openai.com/v1", "gpt-4o-mini", "auto");
        LlmProperties resolved = SettingsResolver.llm(env, Map.of("LLM_API_KEY", "  "));
        assertEquals("env-key-xxxx", resolved.apiKey());
        assertTrue(resolved.hasApiKey());
    }

    @Test
    void ttsAndSttFollowTheSamePrecedence() {
        TtsProperties tts = SettingsResolver.tts(
                new TtsProperties("env-tts", "https://api.openai.com/v1", "tts-1", "nova", "auto"),
                Map.of("TTS_VOICE", "alloy"));
        assertEquals("env-tts", tts.apiKey());
        assertEquals("alloy", tts.voice());
        SttProperties stt = SettingsResolver.stt(
                new SttProperties("", "https://api.openai.com/v1", "whisper-1", "auto"),
                Map.of("STT_API_KEY", "stt-db-key"));
        assertTrue(stt.hasApiKey());
        assertEquals("stt-db-key", stt.apiKey());
        SttProperties unset = SettingsResolver.stt(new SttProperties("", "", "", "auto"), Map.of());
        assertFalse(unset.hasApiKey());
    }
}
