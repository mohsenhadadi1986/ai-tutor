package com.aitutor.project;

/** User-facing import failure. Message must not include file contents or secrets. */
public final class ProjectImportException extends RuntimeException {
    public ProjectImportException(String message) {
        super(message);
    }

    public ProjectImportException(String message, Throwable cause) {
        super(message, cause);
    }
}
