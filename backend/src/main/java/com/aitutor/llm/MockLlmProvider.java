package com.aitutor.llm;

import com.aitutor.lesson.LessonSnapshot;
import com.aitutor.lesson.StreamCancel;
import com.aitutor.project.StudentProject;
import com.fasterxml.jackson.databind.ObjectMapper;

/** Streams a fixed Python HTTP-API lesson as JSON chunks. Used when no API key is set. */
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
        stream(topic, null, cancel, chunks);
    }

    @Override
    public void stream(String topic, StudentProject project, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        emit(mapper.writeValueAsString(MockLesson.projectLesson(topic, project)), cancel, chunks);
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
        emit(mapper.writeValueAsString(MockLesson.answerQuestion(topic, snapshot, project)), cancel, chunks);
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
        emit(mapper.writeValueAsString(MockLesson.reviewCode(topic, snapshot, project)), cancel, chunks);
    }

    private void emit(String json, StreamCancel cancel, ChunkConsumer chunks) throws Exception {
        for (int i = 0; i < json.length(); i += chunkSize) {
            if (cancel.get()) {
                return;
            }
            chunks.accept(json.substring(i, Math.min(json.length(), i + chunkSize)));
        }
    }
}
