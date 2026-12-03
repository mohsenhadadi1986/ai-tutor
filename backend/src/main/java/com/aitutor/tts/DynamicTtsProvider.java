package com.aitutor.tts;

import java.net.http.HttpClient;

import com.aitutor.settings.RuntimeSettings;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

/** Picks browser vs OpenAI-compatible TTS from current settings (DB overrides env) on each call. */
@Component
@Primary
public class DynamicTtsProvider implements TtsProvider {

    private final RuntimeSettings settings;
    private final ObjectMapper mapper;
    private final HttpClient client;
    private final Object lock = new Object();
    private TtsProperties lastProps;
    private TtsProvider last;

    public DynamicTtsProvider(RuntimeSettings settings, ObjectMapper mapper, HttpClient tutorHttpClient) {
        this.settings = settings;
        this.mapper = mapper;
        this.client = tutorHttpClient;
    }

    @Override
    public String id() {
        return current().id();
    }

    @Override
    public boolean available() {
        return current().available();
    }

    @Override
    public TtsAudio speak(String text) throws Exception {
        return current().speak(text);
    }

    private TtsProvider current() {
        TtsProperties props = settings.tts();
        synchronized (lock) {
            if (last != null && props.equals(lastProps)) {
                return last;
            }
            lastProps = props;
            last = TtsConfig.select(props, mapper, client);
            return last;
        }
    }
}
