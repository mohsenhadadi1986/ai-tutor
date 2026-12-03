package com.aitutor.settings;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class SecretMaskerTest {

    @Test
    void masksLastFourCharacters() {
        assertEquals("••••9876", SecretMasker.mask("super-secret-key-9876"));
        assertEquals("••••abcd", SecretMasker.mask("sk-or-v1-abcd"));
    }

    @Test
    void hidesShortSecretsEntirely() {
        assertEquals("••••", SecretMasker.mask("ab"));
        assertEquals("••••", SecretMasker.mask("1234"));
        assertEquals("", SecretMasker.mask(""));
        assertEquals("", SecretMasker.mask(null));
        assertEquals("", SecretMasker.mask("   "));
    }
}
