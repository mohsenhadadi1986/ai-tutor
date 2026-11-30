package com.aitutor.llm;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tutor.llm")
public record LlmProperties(String apiKey, String baseUrl, String model, String provider) {

    public boolean hasApiKey() {
        return apiKey != null && !apiKey.isBlank();
    }

    public String baseUrl() {
        String value = baseUrl == null || baseUrl.isBlank() ? "https://api.openai.com/v1" : baseUrl;
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
    }

    public String model() {
        return model == null || model.isBlank() ? "gpt-4o-mini" : model;
    }

    public String provider() {
        return provider == null || provider.isBlank() ? "auto" : provider.trim().toLowerCase();
    }
}
