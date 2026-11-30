package com.aitutor.llm;

import java.net.URI;

/** Startup log line for the configured LLM. Never includes the API key. */
public final class LlmStartupInfo {

    private LlmStartupInfo() {}

    public static String message(LlmProperties properties, String providerId) {
        return "LLM provider="
                + providerId
                + " baseUrlHost="
                + host(properties.baseUrl())
                + " model="
                + properties.model();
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
