package com.aitutor.tts;

import java.net.URI;

/** Startup log line for TTS. Never includes the API key. */
public final class TtsStartupInfo {

    private TtsStartupInfo() {}

    public static String message(TtsProperties properties, String providerId) {
        return "TTS provider="
                + providerId
                + " baseUrlHost="
                + host(properties.baseUrl())
                + " model="
                + properties.model()
                + " voice="
                + properties.voice();
    }

    static String host(String baseUrl) {
        if (baseUrl == null || baseUrl.isBlank()) {
            return "(none)";
        }
        try {
            String host = URI.create(baseUrl.trim()).getHost();
            return host == null || host.isBlank() ? "(none)" : host;
        } catch (IllegalArgumentException ignored) {
            return "(invalid)";
        }
    }
}
