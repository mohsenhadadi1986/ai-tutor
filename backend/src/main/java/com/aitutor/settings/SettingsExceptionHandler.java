package com.aitutor.settings;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(assignableTypes = SettingsController.class)
public class SettingsExceptionHandler {

    @ExceptionHandler(SettingsException.class)
    ResponseEntity<Map<String, String>> handle(SettingsException ex) {
        return ResponseEntity.status(ex.status()).body(Map.of("error", ex.getMessage()));
    }
}
