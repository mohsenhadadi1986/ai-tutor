package com.aitutor.settings;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tutor.stt")
public record SttProperties(String apiKey, String baseUrl, String model, String provider) {

    public boolean hasApiKey() {
        return apiKey != null && !apiKey.isBlank();
    }

    public String baseUrl() {
        String value = baseUrl == null || baseUrl.isBlank() ? "https://api.openai.com/v1" : baseUrl;
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
    }

    public String model() {
        return model == null || model.isBlank() ? "whisper-1" : model;
    }

    public String provider() {
        return provider == null || provider.isBlank() ? "auto" : provider.trim().toLowerCase();
    }
}
