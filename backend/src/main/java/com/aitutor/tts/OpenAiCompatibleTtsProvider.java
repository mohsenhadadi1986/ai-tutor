package com.aitutor.tts;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * OpenAI-compatible {@code POST /audio/speech}. Base URL, API key, model, and voice
 * come from the environment.
 */
public final class OpenAiCompatibleTtsProvider implements TtsProvider {

    static final int MAX_CHARS = 4096;

    private final TtsProperties properties;
    private final ObjectMapper mapper;
    private final HttpClient client;

    public OpenAiCompatibleTtsProvider(TtsProperties properties, ObjectMapper mapper) {
        this(properties, mapper, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(20)).build());
    }

    OpenAiCompatibleTtsProvider(TtsProperties properties, ObjectMapper mapper, HttpClient client) {
        this.properties = properties;
        this.mapper = mapper;
        this.client = client;
    }

    @Override
    public String id() {
        return "openai-compatible";
    }

    @Override
    public boolean available() {
        return properties.hasApiKey();
    }

    @Override
    public TtsAudio speak(String text) throws Exception {
        String input = text == null ? "" : text.strip();
        if (input.isEmpty()) {
            throw new IllegalArgumentException("TTS text is required.");
        }
        if (input.length() > MAX_CHARS) {
            input = input.substring(0, MAX_CHARS);
        }
        String body = mapper.writeValueAsString(Map.of(
                "model",
                properties.model(),
                "input",
                input,
                "voice",
                properties.voice(),
                "response_format",
                "mp3"));
        HttpRequest request = HttpRequest.newBuilder(URI.create(properties.baseUrl() + "/audio/speech"))
                .timeout(Duration.ofSeconds(45))
                .header("Authorization", "Bearer " + properties.apiKey())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        HttpResponse<byte[]> response = client.send(request, HttpResponse.BodyHandlers.ofByteArray());
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IOException("TTS HTTP " + response.statusCode() + ": " + snippet(response.body()));
        }
        String contentType = response.headers().firstValue("Content-Type").orElse("audio/mpeg");
        int semi = contentType.indexOf(';');
        if (semi > 0) {
            contentType = contentType.substring(0, semi).trim();
        }
        return new TtsAudio(response.body(), contentType);
    }

    private static String snippet(byte[] body) {
        if (body == null || body.length == 0) {
            return "";
        }
        String text = new String(body, StandardCharsets.UTF_8);
        return text.length() > 240 ? text.substring(0, 240) : text;
    }
}
