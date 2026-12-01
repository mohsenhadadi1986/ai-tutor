package com.aitutor.llm;

import com.aitutor.lesson.LessonSnapshot;
import com.aitutor.lesson.StreamCancel;
import com.aitutor.project.StudentProject;

@FunctionalInterface
public interface LlmProvider {

    /**
     * Streams model text for a lesson. Implementations must stop when
     * {@code cancel} is set, and must not throw for malformed model output.
     */
    void stream(String topic, StreamCancel cancel, ChunkConsumer chunks) throws Exception;

    default void stream(String topic, StudentProject project, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        stream(topic, cancel, chunks);
    }

    /** Answer an interrupt using the session snapshot, then continue or replan. */
    default void followUp(String topic, LessonSnapshot snapshot, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        stream(topic, cancel, chunks);
    }

    default void followUp(
            String topic, LessonSnapshot snapshot, StudentProject project, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        followUp(topic, snapshot, cancel, chunks);
    }

    /** Review student edits (hint first, then a fix). */
    default void review(String topic, LessonSnapshot snapshot, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        followUp(topic, snapshot, cancel, chunks);
    }

    default void review(
            String topic, LessonSnapshot snapshot, StudentProject project, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        review(topic, snapshot, cancel, chunks);
    }

    default String id() {
        return getClass().getSimpleName();
    }

    @FunctionalInterface
    interface ChunkConsumer {
        void accept(String chunk) throws Exception;
    }
}
