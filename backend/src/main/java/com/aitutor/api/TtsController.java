package com.aitutor.api;

import java.util.Map;

import com.aitutor.tts.TtsAudio;
import com.aitutor.tts.TtsProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/tts")
public class TtsController {
    private static final Logger log = LoggerFactory.getLogger(TtsController.class);

    private final TtsProvider tts;

    public TtsController(TtsProvider tts) {
        this.tts = tts;
    }

    @GetMapping
    public Map<String, Object> status() {
        return Map.of("provider", tts.id(), "available", tts.available());
    }

    @PostMapping
    public ResponseEntity<byte[]> speak(@RequestBody(required = false) TtsRequest request) {
        String text = request == null ? "" : request.text();
        if (text == null || text.isBlank()) {
            return ResponseEntity.badRequest().build();
        }
        if (!tts.available()) {
            return ResponseEntity.status(503).build();
        }
        try {
            TtsAudio audio = tts.speak(text);
            MediaType type;
            try {
                type = MediaType.parseMediaType(audio.contentType());
            } catch (Exception ex) {
                type = MediaType.parseMediaType("audio/mpeg");
            }
            return ResponseEntity.ok().contentType(type).body(audio.bytes());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().build();
        } catch (Exception ex) {
            log.warn("TTS request failed: {}", ex.getMessage());
            return ResponseEntity.status(502).build();
        }
    }

    public record TtsRequest(String text) {}
}
