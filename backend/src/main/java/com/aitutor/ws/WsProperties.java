package com.aitutor.ws;

import java.util.Arrays;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tutor.ws")
public record WsProperties(String allowedOrigins) {

    static final String DEFAULT_ORIGINS =
            "http://localhost:4200,http://127.0.0.1:4200,http://localhost:8080,http://127.0.0.1:8080";

    public String[] origins() {
        String value = allowedOrigins == null || allowedOrigins.isBlank() ? DEFAULT_ORIGINS : allowedOrigins;
        String[] parsed = Arrays.stream(value.split(","))
                .map(String::trim)
                .filter(part -> !part.isEmpty())
                .map(part -> part.endsWith("/") ? part.substring(0, part.length() - 1) : part)
                .toArray(String[]::new);
        return parsed.length == 0 ? new WsProperties(DEFAULT_ORIGINS).origins() : parsed;
    }
}
