package com.aitutor.tts;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tutor.tts")
public record TtsProperties(String apiKey, String baseUrl, String model, String voice, String provider) {

    public boolean hasApiKey() {
        return apiKey != null && !apiKey.isBlank();
    }

    public String baseUrl() {
        String value = baseUrl == null || baseUrl.isBlank() ? "https://api.openai.com/v1" : baseUrl;
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
    }

    public String model() {
        return model == null || model.isBlank() ? "tts-1" : model;
    }

    public String voice() {
        return voice == null || voice.isBlank() ? "nova" : voice;
    }

    public String provider() {
        return provider == null || provider.isBlank() ? "auto" : provider.trim().toLowerCase();
    }
}
