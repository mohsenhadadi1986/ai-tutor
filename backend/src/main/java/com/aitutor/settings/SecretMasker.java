package com.aitutor.settings;

/** Last-four mask for secrets. Never returns the full value. */
public final class SecretMasker {

    private SecretMasker() {}

    public static String mask(String secret) {
        if (secret == null || secret.isBlank()) {
            return "";
        }
        String value = secret.strip();
        if (value.length() <= 4) {
            return "••••";
        }
        return "••••" + value.substring(value.length() - 4);
    }
}
