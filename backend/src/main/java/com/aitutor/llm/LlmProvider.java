package com.aitutor.llm;

import com.aitutor.lesson.StreamCancel;

@FunctionalInterface
public interface LlmProvider {

    /**
     * Streams model text for a lesson. Implementations must stop when
     * {@code cancel} is set, and must not throw for malformed model output.
     */
    void stream(String topic, StreamCancel cancel, ChunkConsumer chunks) throws Exception;

    default String id() {
        return getClass().getSimpleName();
    }

    @FunctionalInterface
    interface ChunkConsumer {
        void accept(String chunk) throws Exception;
    }
}
