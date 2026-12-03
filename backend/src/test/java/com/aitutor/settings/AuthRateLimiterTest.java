package com.aitutor.settings;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import org.junit.jupiter.api.Test;

class AuthRateLimiterTest {

    @Test
    void blocksAfterMaxFailuresInTheWindow() {
        AuthRateLimiter limiter = new AuthRateLimiter();
        Duration window = Duration.ofMinutes(15);
        assertFalse(limiter.blocked("1.1.1.1", 3, window));
        limiter.fail("1.1.1.1");
        limiter.fail("1.1.1.1");
        assertFalse(limiter.blocked("1.1.1.1", 3, window));
        limiter.fail("1.1.1.1");
        assertTrue(limiter.blocked("1.1.1.1", 3, window));
        assertFalse(limiter.blocked("9.9.9.9", 3, window));
        limiter.success("1.1.1.1");
        assertFalse(limiter.blocked("1.1.1.1", 3, window));
    }
}
