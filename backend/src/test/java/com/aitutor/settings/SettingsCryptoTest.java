package com.aitutor.settings;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.junit.jupiter.api.Test;

class SettingsCryptoTest {

    private static final byte[] KEY = "0123456789abcdef0123456789abcdef".getBytes(StandardCharsets.UTF_8);

    @Test
    void roundTripsPlaintext() {
        String packed = SettingsCrypto.encrypt("sk-live-secret", KEY);
        assertNotEquals("sk-live-secret", packed);
        assertEquals("sk-live-secret", SettingsCrypto.decrypt(packed, KEY));
    }

    @Test
    void usesAFreshIvEachTime() {
        assertNotEquals(SettingsCrypto.encrypt("same", KEY), SettingsCrypto.encrypt("same", KEY));
    }

    @Test
    void rejectsTamperedCiphertext() {
        String packed = SettingsCrypto.encrypt("hello", KEY);
        byte[] data = Base64.getDecoder().decode(packed);
        data[data.length - 1] ^= 0x01;
        String tampered = Base64.getEncoder().encodeToString(data);
        assertThrows(IllegalStateException.class, () -> SettingsCrypto.decrypt(tampered, KEY));
    }

    @Test
    void decodesOpensslBase64Key() {
        String encoded = Base64.getEncoder().encodeToString(KEY);
        assertEquals(32, SettingsCrypto.decodeKey(encoded).length);
        assertNull(SettingsCrypto.decodeKey(""));
        assertNull(SettingsCrypto.decodeKey("too-short"));
    }

    @Test
    void packedFormIsNotTheSecret() {
        String packed = SettingsCrypto.encrypt("sk-live-secret", KEY);
        assertTrue(packed.matches("[A-Za-z0-9+/=]+"));
        assertTrue(packed.length() > 20);
    }
}
