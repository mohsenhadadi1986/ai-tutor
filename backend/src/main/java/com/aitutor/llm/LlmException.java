package com.aitutor.llm;

import java.io.IOException;

/** Typed provider failure. {@code message} is safe to show in the UI; it never contains API keys. */
public final class LlmException extends IOException {

    private final String code;
    private final int status;

    public LlmException(String code, String message) {
        this(code, message, 0);
    }

    public LlmException(String code, String message, int status) {
        super(message);
        this.code = code == null || code.isBlank() ? "provider_error" : code;
        this.status = status;
    }

    public String code() {
        return code;
    }

    public int status() {
        return status;
    }
}
