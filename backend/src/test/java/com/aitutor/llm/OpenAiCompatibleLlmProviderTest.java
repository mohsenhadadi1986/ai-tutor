package com.aitutor.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.BufferedReader;
import java.io.StringReader;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import com.aitutor.lesson.EventStreamParser;
import com.aitutor.lesson.StreamCancel;
import com.aitutor.lesson.TutorEventValidator;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class OpenAiCompatibleLlmProviderTest {

    @Test
    void readsSseDeltasIntoTutorEvents() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        String eventJson = "{\"id\":\"intro\",\"type\":\"say\",\"text\":\"Layers first\"}";
        StringBuilder sse = new StringBuilder();
        for (int i = 0; i < eventJson.length(); i += 8) {
            String piece = eventJson.substring(i, Math.min(eventJson.length(), i + 8));
            String data = mapper.writeValueAsString(
                    Map.of("choices", List.of(Map.of("delta", Map.of("content", piece)))));
            sse.append("data: ").append(data).append("\n\n");
        }
        sse.append("data: [DONE]\n");
        OpenAiCompatibleLlmProvider provider = new OpenAiCompatibleLlmProvider(
                new LlmProperties("test-key", "http://example.invalid/v1", "test-model", "openai"), mapper);
        EventStreamParser parser = new EventStreamParser(mapper, new TutorEventValidator());
        List<String> chunks = new ArrayList<>();
        List<com.aitutor.event.TutorEvent> events = new ArrayList<>();
        provider.readSse(new BufferedReader(new StringReader(sse.toString())), new StreamCancel(), chunk -> {
            chunks.add(chunk);
            events.addAll(parser.push(chunk));
        });
        events.addAll(parser.finish());
        assertEquals(eventJson, String.join("", chunks));
        assertTrue(events.stream().anyMatch(event -> "intro".equals(event.id())));
        assertEquals("Layers first", events.getFirst().text());
    }

    @Test
    void ignoresDoneAndBlankSseLines() {
        ObjectMapper mapper = new ObjectMapper();
        assertEquals(
                "Hi",
                OpenAiCompatibleLlmProvider.contentFromSseLine(
                        mapper, "data: {\"choices\":[{\"delta\":{\"content\":\"Hi\"}}]}"));
        assertEquals("", OpenAiCompatibleLlmProvider.contentFromSseLine(mapper, "data: [DONE]"));
        assertEquals("", OpenAiCompatibleLlmProvider.contentFromSseLine(mapper, "data:"));
    }
}
