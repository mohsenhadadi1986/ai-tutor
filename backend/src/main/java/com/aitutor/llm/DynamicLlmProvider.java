package com.aitutor.llm;

import java.net.http.HttpClient;

import com.aitutor.lesson.LessonSnapshot;
import com.aitutor.lesson.StreamCancel;
import com.aitutor.project.StudentProject;
import com.aitutor.settings.RuntimeSettings;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

/** Picks mock vs OpenAI-compatible from current settings (DB overrides env) on each call. */
@Component
@Primary
public class DynamicLlmProvider implements LlmProvider {

    private final RuntimeSettings settings;
    private final ObjectMapper mapper;
    private final HttpClient client;
    private final Object lock = new Object();
    private LlmProperties lastProps;
    private LlmProvider last;

    public DynamicLlmProvider(RuntimeSettings settings, ObjectMapper mapper, HttpClient tutorHttpClient) {
        this.settings = settings;
        this.mapper = mapper;
        this.client = tutorHttpClient;
    }

    @Override
    public String id() {
        return current().id();
    }

    @Override
    public void stream(String topic, StreamCancel cancel, ChunkConsumer chunks) throws Exception {
        current().stream(topic, cancel, chunks);
    }

    @Override
    public void stream(String topic, StudentProject project, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        current().stream(topic, project, cancel, chunks);
    }

    @Override
    public void followUp(String topic, LessonSnapshot snapshot, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        current().followUp(topic, snapshot, cancel, chunks);
    }

    @Override
    public void followUp(
            String topic, LessonSnapshot snapshot, StudentProject project, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        current().followUp(topic, snapshot, project, cancel, chunks);
    }

    @Override
    public void review(String topic, LessonSnapshot snapshot, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        current().review(topic, snapshot, cancel, chunks);
    }

    @Override
    public void review(
            String topic, LessonSnapshot snapshot, StudentProject project, StreamCancel cancel, ChunkConsumer chunks)
            throws Exception {
        current().review(topic, snapshot, project, cancel, chunks);
    }

    private LlmProvider current() {
        LlmProperties props = settings.llm();
        synchronized (lock) {
            if (last != null && props.equals(lastProps)) {
                return last;
            }
            lastProps = props;
            last = LlmConfig.select(props, mapper, client);
            return last;
        }
    }
}
