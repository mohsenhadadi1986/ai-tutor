package com.aitutor.settings;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.aitutor.event.TutorEvent;
import com.aitutor.lesson.EventStreamParser;
import com.aitutor.lesson.TutorEventValidator;
import com.aitutor.llm.LlmErrors;
import com.aitutor.llm.LlmException;
import com.aitutor.llm.LlmProbe;
import com.aitutor.llm.LlmProperties;
import com.aitutor.llm.OpenAiCompatibleLlmProvider;
import com.aitutor.settings.SettingsDtos.ConnectionTestResult;
import com.aitutor.tts.TtsProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

/** Live checks against OpenAI-compatible endpoints. Never includes keys in the result. */
@Component
public class ConnectionTester {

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
            return new ConnectionTestResult(
                    true, "llm", "Provider is mock. The sample lesson is used; no remote call was made.");
        }
        long started = System.nanoTime();
        try {
            String body = mapper.writeValueAsString(Map.of(
                    "model",
                    properties.model(),
                    "stream",
                    true,
                    "temperature",
                    0,
                    "max_tokens",
                    400,
                    "messages",
                    List.of(
                            Map.of("role", "system", "content", LlmProbe.SYSTEM),
                            Map.of("role", "user", "content", LlmProbe.USER))));
            HttpRequest request = HttpRequest.newBuilder(URI.create(properties.baseUrl() + "/chat/completions"))
                    .timeout(Duration.ofSeconds(45))
                    .header("Authorization", "Bearer " + properties.apiKey())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> response =
                    client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            long latencyMs = Duration.ofNanos(System.nanoTime() - started).toMillis();
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                LlmException error = LlmErrors.fromHttp(response.statusCode(), response.body(), properties.apiKey());
                return new ConnectionTestResult(false, "llm", error.getMessage(), error.code(), latencyMs);
            }
            String content = completionContent(mapper, response.body());
            EventStreamParser parser = new EventStreamParser(mapper, new TutorEventValidator());
            List<TutorEvent> events = new ArrayList<>();
            events.addAll(parser.push(content == null ? "" : content));
            events.addAll(parser.finish());
            if (events.isEmpty()) {
                return new ConnectionTestResult(
                        false, "llm", LlmErrors.MSG_FORMAT, LlmErrors.INVALID_FORMAT, latencyMs);
            }
            String extra = quotaNote(properties, response);
            String message = "Passed in " + latencyMs + " ms. Lesson JSON is valid.";
            if (!extra.isBlank()) {
                message += " " + extra;
            }
            return new ConnectionTestResult(true, "llm", message, null, latencyMs);
        } catch (HttpTimeoutException ex) {
            long latencyMs = Duration.ofNanos(System.nanoTime() - started).toMillis();
            return new ConnectionTestResult(false, "llm", LlmErrors.MSG_TIMEOUT, LlmErrors.TIMEOUT, latencyMs);
        } catch (Exception ex) {
            LlmException mapped = LlmErrors.fromThrowable(ex, properties.apiKey());
            return new ConnectionTestResult(false, "llm", mapped.getMessage(), mapped.code(), null);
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
            HttpResponse<String> response =
                    client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            return status("stt", response.statusCode(), response.body(), properties.apiKey());
        } catch (Exception ex) {
            return fail("stt", ex, properties.apiKey());
        }
    }

    static String completionContent(ObjectMapper mapper, String body) {
        if (body == null || body.isBlank()) {
            return "";
        }
        if (body.contains("data:")) {
            StringBuilder out = new StringBuilder();
            for (String line : body.split("\\R")) {
                String delta = OpenAiCompatibleLlmProvider.contentFromSseLine(mapper, line.trim());
                if (delta != null && !delta.isEmpty()) {
                    out.append(delta);
                }
            }
            if (!out.isEmpty()) {
                return out.toString();
            }
        }
        try {
            JsonNode node = mapper.readTree(body);
            JsonNode content = node.path("choices").path(0).path("message").path("content");
            if (content.isTextual()) {
                return content.asText();
            }
            JsonNode text = node.path("choices").path(0).path("text");
            if (text.isTextual()) {
                return text.asText();
            }
        } catch (Exception ignored) {
            // not a chat-completions envelope; parser may still find events
        }
        return body;
    }

    private String quotaNote(LlmProperties properties, HttpResponse<String> response) {
        List<String> parts = new ArrayList<>();
        response.headers()
                .firstValue("x-ratelimit-remaining")
                .ifPresent(remaining -> parts.add("Rate-limit remaining: " + remaining + "."));
        response.headers()
                .firstValue("x-ratelimit-limit")
                .ifPresent(limit -> parts.add("Rate-limit: " + limit + "."));
        String keyInfo = fetchOpenRouterKey(properties);
        if (!keyInfo.isBlank()) {
            parts.add(keyInfo);
        }
        return String.join(" ", parts);
    }

    private String fetchOpenRouterKey(LlmProperties properties) {
        String base = properties.baseUrl() == null ? "" : properties.baseUrl().toLowerCase(Locale.ROOT);
        if (!base.contains("openrouter.ai")) {
            return "";
        }
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(properties.baseUrl() + "/key"))
                    .timeout(Duration.ofSeconds(4))
                    .header("Authorization", "Bearer " + properties.apiKey())
                    .GET()
                    .build();
            HttpResponse<String> response =
                    client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                return fetchOpenRouterCredits(properties);
            }
            JsonNode data = mapper.readTree(response.body()).path("data");
            if (data.isMissingNode()) {
                return fetchOpenRouterCredits(properties);
            }
            String remaining = data.path("limit_remaining").asText("");
            String limit = data.path("limit").asText("");
            if (remaining.isBlank() && limit.isBlank()) {
                return fetchOpenRouterCredits(properties);
            }
            if (limit.isBlank() || "null".equals(limit)) {
                return "Credits remaining: " + remaining + ".";
            }
            return "Credits remaining: " + remaining + " of " + limit + ".";
        } catch (Exception ignored) {
            return fetchOpenRouterCredits(properties);
        }
    }

    private String fetchOpenRouterCredits(LlmProperties properties) {
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(properties.baseUrl() + "/credits"))
                    .timeout(Duration.ofSeconds(4))
                    .header("Authorization", "Bearer " + properties.apiKey())
                    .GET()
                    .build();
            HttpResponse<String> response =
                    client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                return "";
            }
            JsonNode data = mapper.readTree(response.body()).path("data");
            String credits = data.path("total_credits").asText("");
            String usage = data.path("total_usage").asText("");
            if (credits.isBlank()) {
                return "";
            }
            if (usage.isBlank()) {
                return "Credits: " + credits + ".";
            }
            return "Credits: " + credits + ", usage: " + usage + ".";
        } catch (Exception ignored) {
            return "";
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
        String snippet = LlmErrors.redact(body, apiKey);
        if (code >= 200 && code < 300) {
            return new ConnectionTestResult(true, service, "Connection succeeded (HTTP " + code + ").");
        }
        String detail = snippet.isBlank() ? "" : ": " + snippet;
        return new ConnectionTestResult(false, service, "HTTP " + code + detail);
    }

    private ConnectionTestResult fail(String service, Exception ex, String apiKey) {
        String message = LlmErrors.redact(ex.getMessage(), apiKey);
        if (message.isBlank()) {
            message = "Request failed";
        }
        return new ConnectionTestResult(false, service, message);
    }

    static String redact(String text, String apiKey) {
        return LlmErrors.redact(text, apiKey);
    }
}
