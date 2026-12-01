package com.aitutor.tts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import org.junit.jupiter.api.Test;

class TtsStartupInfoTest {

    @Test
    void logsProviderHostModelAndVoiceNeverTheKey() {
        TtsProperties properties =
                new TtsProperties("sk-secret-key", "https://api.openai.com/v1", "tts-1", "nova", "auto");
        String line = TtsStartupInfo.message(properties, "openai-compatible");
        assertEquals(
                "TTS provider=openai-compatible baseUrlHost=api.openai.com model=tts-1 voice=nova",
                line);
        assertFalse(line.contains("sk-secret-key"));
        assertFalse(line.contains("secret"));
    }
}
