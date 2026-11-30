package com.aitutor.llm;

import com.aitutor.lesson.StreamCancel;
import com.fasterxml.jackson.databind.ObjectMapper;

/** Streams a fixed Java + Angular lesson as JSON chunks. Used when no API key is set. */
public final class MockLlmProvider implements LlmProvider {

    private final ObjectMapper mapper;
    private final int chunkSize;

    public MockLlmProvider(ObjectMapper mapper) {
        this(mapper, 24);
    }

    public MockLlmProvider(ObjectMapper mapper, int chunkSize) {
        this.mapper = mapper;
        this.chunkSize = Math.max(1, chunkSize);
    }

    @Override
    public String id() {
        return "mock";
    }

    @Override
    public void stream(String topic, StreamCancel cancel, ChunkConsumer chunks) throws Exception {
        String json = mapper.writeValueAsString(MockLesson.projectLesson(topic));
        for (int i = 0; i < json.length(); i += chunkSize) {
            if (cancel.get()) {
                return;
            }
            chunks.accept(json.substring(i, Math.min(json.length(), i + chunkSize)));
        }
    }
}
