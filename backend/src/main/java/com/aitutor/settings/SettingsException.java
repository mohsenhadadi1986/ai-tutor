package com.aitutor.settings;

public class SettingsException extends RuntimeException {

    private final int status;

    public SettingsException(int status, String message) {
        super(message);
        this.status = status;
    }

    public int status() {
        return status;
    }
}
