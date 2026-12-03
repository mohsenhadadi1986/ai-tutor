package com.aitutor.settings;

import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

/** In-memory failed-attempt window for admin auth. */
@Component
public class AuthRateLimiter {

    private final ConcurrentHashMap<String, Deque<Long>> failures = new ConcurrentHashMap<>();

    public boolean blocked(String client, int maxAttempts, Duration window) {
        if (client == null || client.isBlank()) {
            client = "unknown";
        }
        prune(client, window);
        Deque<Long> times = failures.get(client);
        return times != null && times.size() >= maxAttempts;
    }

    public void fail(String client) {
        if (client == null || client.isBlank()) {
            client = "unknown";
        }
        failures.compute(client, (key, times) -> {
            Deque<Long> next = times == null ? new ArrayDeque<>() : times;
            next.addLast(System.currentTimeMillis());
            return next;
        });
    }

    public void success(String client) {
        if (client == null || client.isBlank()) {
            return;
        }
        failures.remove(client);
    }

    void reset() {
        failures.clear();
    }

    private void prune(String client, Duration window) {
        long cutoff = System.currentTimeMillis() - window.toMillis();
        failures.computeIfPresent(client, (key, times) -> {
            while (!times.isEmpty() && times.peekFirst() < cutoff) {
                times.removeFirst();
            }
            return times.isEmpty() ? null : times;
        });
    }
}
