package com.aitutor.tts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class TtsProviderSelectionTest {

    @Test
    void autoWithoutKeyUsesBrowserFallback() {
        TtsProperties properties =
                new TtsProperties("", "https://api.openai.com/v1", "tts-1", "nova", "auto");
        TtsProvider provider = TtsConfig.select(properties);
        assertEquals("browser", provider.id());
        assertFalse(provider.available());
    }

    @Test
    void autoWithKeyUsesOpenAiCompatible() {
        TtsProperties properties =
                new TtsProperties("sk-test", "https://api.openai.com/v1", "tts-1", "nova", "auto");
        TtsProvider provider = TtsConfig.select(properties);
        assertEquals("openai-compatible", provider.id());
        assertTrue(provider.available());
    }

    @Test
    void browserForceIgnoresAKey() {
        TtsProperties properties =
                new TtsProperties("sk-test", "https://api.openai.com/v1", "tts-1", "nova", "browser");
        TtsProvider provider = TtsConfig.select(properties);
        assertEquals("browser", provider.id());
        assertFalse(provider.available());
    }

    @Test
    void noneForceIgnoresAKey() {
        TtsProperties properties =
                new TtsProperties("sk-test", "https://api.openai.com/v1", "tts-1", "nova", "none");
        TtsProvider provider = TtsConfig.select(properties);
        assertEquals("browser", provider.id());
        assertFalse(provider.available());
    }

    @Test
    void missingKeyOnNamedOpenAiFallsBackToBrowser() {
        TtsProperties properties =
                new TtsProperties("  ", "https://api.openai.com/v1", "tts-1", "nova", "openai");
        TtsProvider provider = TtsConfig.select(properties);
        assertEquals("browser", provider.id());
        assertFalse(provider.available());
    }
}
