package com.aitutor.lesson;

import java.io.Closeable;
import java.io.IOException;
import java.util.concurrent.atomic.AtomicBoolean;

/** Cancels an in-flight LLM stream for one session without tearing down the JVM. */
public final class StreamCancel {
    private final AtomicBoolean cancelled = new AtomicBoolean();
    private volatile Closeable body;

    public boolean get() {
        return cancelled.get();
    }

    public void attach(Closeable closeable) {
        body = closeable;
        if (cancelled.get()) {
            closeQuietly(closeable);
        }
    }

    public void cancel() {
        cancelled.set(true);
        closeQuietly(body);
    }

    private static void closeQuietly(Closeable closeable) {
        if (closeable == null) {
            return;
        }
        try {
            closeable.close();
        } catch (IOException ignored) {
            // Closing a cancelled stream is best-effort.
        }
    }
}
