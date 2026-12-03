package com.aitutor.settings;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tutor.admin")
public record AdminProperties(String token, Integer maxFailedAttempts, Integer attemptWindowSeconds) {

    public AdminProperties {
        token = token == null ? "" : token;
        if (maxFailedAttempts == null || maxFailedAttempts <= 0) {
            maxFailedAttempts = 5;
        }
        if (attemptWindowSeconds == null || attemptWindowSeconds <= 0) {
            attemptWindowSeconds = 900;
        }
    }

    public boolean configured() {
        return !token.isBlank();
    }
}
