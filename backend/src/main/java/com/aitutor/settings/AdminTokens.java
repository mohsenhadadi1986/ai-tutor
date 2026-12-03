package com.aitutor.settings;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/** Constant-time admin token comparison. Never logs the token. */
public final class AdminTokens {

    private AdminTokens() {}

    public static boolean matches(String expected, String provided) {
        if (expected == null || expected.isBlank()) {
            return false;
        }
        byte[] left = sha256(expected);
        byte[] right = sha256(provided == null ? "" : provided);
        return MessageDigest.isEqual(left, right);
    }

    static String bearer(String header) {
        if (header == null) {
            return "";
        }
        String value = header.trim();
        if (value.length() >= 7 && value.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return value.substring(7).trim();
        }
        return "";
    }

    private static byte[] sha256(String value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is required", ex);
        }
    }
}
