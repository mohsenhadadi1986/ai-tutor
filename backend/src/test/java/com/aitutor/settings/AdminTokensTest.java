package com.aitutor.settings;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class AdminTokensTest {

    @Test
    void acceptsTheExpectedToken() {
        assertTrue(AdminTokens.matches("correct-token", "correct-token"));
        assertFalse(AdminTokens.matches("correct-token", "wrong-token"));
        assertFalse(AdminTokens.matches("correct-token", ""));
        assertFalse(AdminTokens.matches("correct-token", null));
        assertFalse(AdminTokens.matches("", "anything"));
        assertFalse(AdminTokens.matches(null, "anything"));
    }

    @Test
    void readsBearerHeader() {
        assertEquals("abc", AdminTokens.bearer("Bearer abc"));
        assertEquals("abc", AdminTokens.bearer("bearer abc"));
        assertEquals("", AdminTokens.bearer("Basic abc"));
        assertEquals("", AdminTokens.bearer(null));
    }
}
