package com.aitutor.llm;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;

import com.aitutor.lesson.LessonSnapshot;
import com.aitutor.lesson.StreamCancel;
import com.aitutor.project.StudentProject;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * OpenAI-compatible {@code POST /chat/completions} with SSE streaming.
 * Base URL, API key, and model come from the environment.
 */
public final class OpenAiCompatibleLlmProvider implements LlmProvider {

    private final LlmProperties properties;
    private final ObjectMapper mapper;
    private final HttpClient client;

    public OpenAiCompatibleLlmProvider(LlmProperties properties, ObjectMapper mapper) {
        this(properties, mapper, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(20)).build());
    }

    OpenAiCompatibleLlmProvider(LlmProperties properties, ObjectMapper mapper, HttpClient client) {
        this.properties = properties;
        this.mapper = mapper;
        this.client = client;
    }

    @Override
    public String id() {
        return "openai-compatible";
    }

    @Override
    public void stream(String topic, StreamCancel cancel, ChunkConsumer chunks) throws Exception {
        stream(topic, null, cancel, chunks);
    }

    @Override
    public void stream(String topic, StudentProject project, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        post(TeacherPrompt.userMessage(topic, project), cancel, chunks);
    }

    @Override
    public void followUp(String topic, LessonSnapshot snapshot, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        followUp(topic, snapshot, null, cancel, chunks);
    }

    @Override
    public void followUp(
            String topic, LessonSnapshot snapshot, StudentProject project, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        post(TeacherPrompt.followUpMessage(topic, snapshot, project), cancel, chunks);
    }

    @Override
    public void review(String topic, LessonSnapshot snapshot, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        review(topic, snapshot, null, cancel, chunks);
    }

    @Override
    public void review(
            String topic, LessonSnapshot snapshot, StudentProject project, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        post(TeacherPrompt.reviewMessage(topic, snapshot, project), cancel, chunks);
    }

    private void post(String user, StreamCancel cancel, ChunkConsumer chunks) throws Exception {
        if (cancel.get()) {
            return;
        }
        String body = mapper.writeValueAsString(Map.of(
                "model",
                properties.model(),
                "stream",
                true,
                "temperature",
                0.4,
                "messages",
                List.of(
                        Map.of("role", "system", "content", TeacherPrompt.SYSTEM),
                        Map.of("role", "user", "content", user))));
        HttpRequest request = HttpRequest.newBuilder(URI.create(properties.baseUrl() + "/chat/completions"))
                .timeout(Duration.ofMinutes(5))
                .header("Authorization", "Bearer " + properties.apiKey())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        HttpResponse<InputStream> response;
        try {
            response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
        } catch (HttpTimeoutException ex) {
            throw new LlmException(LlmErrors.TIMEOUT, LlmErrors.MSG_TIMEOUT);
        }
        InputStream stream = response.body();
        cancel.attach(stream);
        try (stream;
                BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw LlmErrors.fromHttp(response.statusCode(), readLimited(reader), properties.apiKey());
            }
            readSse(reader, cancel, chunks);
        } catch (LlmException ex) {
            if (cancel.get()) {
                return;
            }
            throw ex;
        } catch (IOException ex) {
            if (cancel.get()) {
                return;
            }
            throw LlmErrors.fromThrowable(ex, properties.apiKey());
        }
    }

    void readSse(BufferedReader reader, StreamCancel cancel, ChunkConsumer chunks) throws Exception {
        String line;
        StringBuilder nonSse = new StringBuilder();
        boolean sawSse = false;
        while (!cancel.get() && (line = reader.readLine()) != null) {
            String delta = contentFromSseLine(mapper, line);
            if (delta != null) {
                sawSse = true;
                if (!delta.isEmpty()) {
                    chunks.accept(delta);
                }
                continue;
            }
            if (line.isEmpty() || line.startsWith("event:") || line.startsWith(":")) {
                continue;
            }
            if (!sawSse && !line.startsWith("data:")) {
                nonSse.append(line);
            }
        }
        if (!sawSse && !cancel.get() && !nonSse.isEmpty()) {
            String content = messageContent(nonSse.toString());
            if (content != null && !content.isEmpty()) {
                chunks.accept(content);
            }
        }
    }

    public static String contentFromSseLine(ObjectMapper mapper, String line) {
        if (line == null || !line.startsWith("data:")) {
            return null;
        }
        String data = line.substring(5).trim();
        if (data.isEmpty() || "[DONE]".equals(data)) {
            return "";
        }
        try {
            JsonNode node = mapper.readTree(data);
            JsonNode delta = node.path("choices").path(0).path("delta").path("content");
            return delta.isTextual() ? delta.asText() : "";
        } catch (IOException ignored) {
            return "";
        }
    }

    private String messageContent(String json) {
        try {
            JsonNode node = mapper.readTree(json);
            JsonNode content = node.path("choices").path(0).path("message").path("content");
            return content.isTextual() ? content.asText() : json;
        } catch (IOException ignored) {
            return json;
        }
    }

    private static String readLimited(BufferedReader reader) throws IOException {
        StringBuilder text = new StringBuilder();
        String line;
        while ((line = reader.readLine()) != null && text.length() < 400) {
            text.append(line);
        }
        return text.toString();
    }
}
