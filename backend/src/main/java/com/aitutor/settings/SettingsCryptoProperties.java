package com.aitutor.settings;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tutor.settings")
public record SettingsCryptoProperties(String encryptionKey) {

    public SettingsCryptoProperties {
        encryptionKey = encryptionKey == null ? "" : encryptionKey;
    }

    public byte[] keyBytes() {
        return SettingsCrypto.decodeKey(encryptionKey);
    }

    public boolean ready() {
        return keyBytes() != null;
    }
}
