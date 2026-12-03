package com.aitutor.settings;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

import com.aitutor.llm.LlmProperties;
import com.aitutor.settings.SettingsDtos.ConnectionTestResult;
import com.aitutor.tts.TtsProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

/** Tiny live checks against OpenAI-compatible endpoints. Never includes keys in the result. */
@Component
public class ConnectionTester {

    private static final Pattern SECRET_PATTERN =
            Pattern.compile("(?i)(sk-[a-z0-9_\\-|]+|bearer\\s+\\S+|api[_-]?key[=:]\\s*\\S+)");

    private final HttpClient client;
    private final ObjectMapper mapper;

    public ConnectionTester(HttpClient tutorHttpClient, ObjectMapper mapper) {
        this.client = tutorHttpClient;
        this.mapper = mapper;
    }

    public ConnectionTestResult testLlm(LlmProperties properties) {
        if (properties == null || !properties.hasApiKey()) {
            return new ConnectionTestResult(false, "llm", "No API key is set. The mock lesson will be used.");
        }
        if ("mock".equals(properties.provider())) {
            return new ConnectionTestResult(true, "llm", "Provider is mock. The sample lesson is used; no remote call was made.");
        }
        try {
            String body = mapper.writeValueAsString(Map.of(
                    "model",
                    properties.model(),
                    "max_tokens",
                    1,
                    "messages",
                    List.of(Map.of("role", "user", "content", "ping"))));
            return postJson(properties.baseUrl() + "/chat/completions", properties.apiKey(), body, "llm");
        } catch (Exception ex) {
            return fail("llm", ex, properties.apiKey());
        }
    }

    public ConnectionTestResult testTts(TtsProperties properties) {
        if (properties == null || !properties.hasApiKey()) {
            return new ConnectionTestResult(
                    true, "tts", "No TTS key is set. The browser Web Speech API will be used.");
        }
        String provider = properties.provider();
        if ("browser".equals(provider) || "none".equals(provider)) {
            return new ConnectionTestResult(
                    true, "tts", "Provider is " + provider + ". Server TTS is skipped; no remote call was made.");
        }
        try {
            String body = mapper.writeValueAsString(Map.of(
                    "model",
                    properties.model(),
                    "input",
                    "ok",
                    "voice",
                    properties.voice(),
                    "response_format",
                    "mp3"));
            return postJson(properties.baseUrl() + "/audio/speech", properties.apiKey(), body, "tts");
        } catch (Exception ex) {
            return fail("tts", ex, properties.apiKey());
        }
    }

    public ConnectionTestResult testStt(SttProperties properties) {
        if (properties == null || !properties.hasApiKey()) {
            return new ConnectionTestResult(
                    true, "stt", "No STT key is set. Mic input uses the browser Speech Recognition API.");
        }
        if ("browser".equals(properties.provider())) {
            return new ConnectionTestResult(
                    true, "stt", "Provider is browser. Mic input uses the Web Speech API; no remote call was made.");
        }
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(properties.baseUrl() + "/models"))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + properties.apiKey())
                    .GET()
                    .build();
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            return status("stt", response.statusCode(), response.body(), properties.apiKey());
        } catch (Exception ex) {
            return fail("stt", ex, properties.apiKey());
        }
    }

    private ConnectionTestResult postJson(String url, String apiKey, String body, String service)
            throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(15))
                .header("Authorization", "Bearer " + apiKey)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        return status(service, response.statusCode(), response.body(), apiKey);
    }

    private ConnectionTestResult status(String service, int code, String body, String apiKey) {
        String snippet = redact(body, apiKey);
        if (code >= 200 && code < 300) {
            return new ConnectionTestResult(true, service, "Connection succeeded (HTTP " + code + ").");
        }
        String detail = snippet.isBlank() ? "" : ": " + snippet;
        return new ConnectionTestResult(false, service, "HTTP " + code + detail);
    }

    private ConnectionTestResult fail(String service, Exception ex, String apiKey) {
        String message = redact(ex.getMessage(), apiKey);
        if (message.isBlank()) {
            message = "Request failed";
        }
        return new ConnectionTestResult(false, service, message);
    }

    static String redact(String text, String apiKey) {
        if (text == null) {
            return "";
        }
        String out = text;
        if (apiKey != null && apiKey.length() >= 4) {
            out = out.replace(apiKey, "[redacted]");
        }
        out = SECRET_PATTERN.matcher(out).replaceAll("[redacted]");
        out = out.replace('\n', ' ').replace('\r', ' ');
        if (out.length() > 240) {
            out = out.substring(0, 240);
        }
        return out.toLowerCase(Locale.ROOT).contains("sk-") ? SECRET_PATTERN.matcher(out).replaceAll("[redacted]") : out;
    }
}
