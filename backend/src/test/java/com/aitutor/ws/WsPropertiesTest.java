package com.aitutor.ws;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class WsPropertiesTest {

    @Test
    void blankFallsBackToLocalhostDevOrigins() {
        String[] origins = new WsProperties("  ").origins();
        assertArrayEquals(
                new String[] {
                    "http://localhost:4200",
                    "http://127.0.0.1:4200",
                    "http://localhost:8080",
                    "http://127.0.0.1:8080"
                },
                origins);
        assertArrayEquals(origins, new WsProperties(null).origins());
    }

    @Test
    void parsesCommaSeparatedOriginsAndDropsEmptyTokens() {
        String[] origins = new WsProperties(" https://tutor.ai-eos.it , , http://localhost:4200/ ").origins();
        assertEquals(2, origins.length);
        assertEquals("https://tutor.ai-eos.it", origins[0]);
        assertEquals("http://localhost:4200", origins[1]);
    }

    @Test
    void commasOnlyFallBackToLocalhostDevOrigins() {
        assertArrayEquals(new WsProperties(null).origins(), new WsProperties(", ,").origins());
    }
}
