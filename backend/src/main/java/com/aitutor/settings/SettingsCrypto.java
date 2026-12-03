package com.aitutor.settings;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** AES-256-GCM for secret settings at rest. Packed as base64(iv || ciphertext+tag). */
public final class SettingsCrypto {

    static final int KEY_LENGTH = 32;
    private static final int IV_LENGTH = 12;
    private static final int TAG_BITS = 128;
    private static final String TRANSFORM = "AES/GCM/NoPadding";

    private SettingsCrypto() {}

    public static byte[] decodeKey(String configured) {
        if (configured == null || configured.isBlank()) {
            return null;
        }
        String trimmed = configured.trim();
        try {
            byte[] decoded = Base64.getDecoder().decode(trimmed);
            if (decoded.length == KEY_LENGTH) {
                return decoded;
            }
        } catch (IllegalArgumentException ignored) {
            // fall through to raw bytes
        }
        byte[] raw = trimmed.getBytes(StandardCharsets.UTF_8);
        return raw.length == KEY_LENGTH ? raw : null;
    }

    public static String encrypt(String plaintext, byte[] key) {
        if (plaintext == null) {
            throw new IllegalArgumentException("plaintext is required");
        }
        requireKey(key);
        try {
            byte[] iv = new byte[IV_LENGTH];
            new SecureRandom().nextBytes(iv);
            Cipher cipher = Cipher.getInstance(TRANSFORM);
            cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(TAG_BITS, iv));
            byte[] ciphertext = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
            ByteBuffer buffer = ByteBuffer.allocate(iv.length + ciphertext.length);
            buffer.put(iv);
            buffer.put(ciphertext);
            return Base64.getEncoder().encodeToString(buffer.array());
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Could not encrypt setting", ex);
        }
    }

    public static String decrypt(String packed, byte[] key) {
        if (packed == null || packed.isBlank()) {
            return "";
        }
        requireKey(key);
        try {
            byte[] data = Base64.getDecoder().decode(packed.trim());
            if (data.length <= IV_LENGTH) {
                throw new IllegalArgumentException("ciphertext is too short");
            }
            ByteBuffer buffer = ByteBuffer.wrap(data);
            byte[] iv = new byte[IV_LENGTH];
            buffer.get(iv);
            byte[] ciphertext = new byte[buffer.remaining()];
            buffer.get(ciphertext);
            Cipher cipher = Cipher.getInstance(TRANSFORM);
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(TAG_BITS, iv));
            return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
        } catch (IllegalArgumentException | GeneralSecurityException ex) {
            throw new IllegalStateException("Could not decrypt setting", ex);
        }
    }

    private static void requireKey(byte[] key) {
        if (key == null || key.length != KEY_LENGTH) {
            throw new IllegalStateException("SETTINGS_ENCRYPTION_KEY must be 32 bytes (openssl rand -base64 32)");
        }
    }
}
