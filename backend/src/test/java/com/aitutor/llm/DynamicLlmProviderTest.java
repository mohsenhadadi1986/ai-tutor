package com.aitutor.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicReference;

import com.aitutor.settings.RuntimeSettings;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class DynamicLlmProviderTest {

    @Test
    void switchesFromMockToOpenAiWhenAKeyAppears() {
        AtomicReference<LlmProperties> current =
                new AtomicReference<>(new LlmProperties("", "https://api.openai.com/v1", "gpt-4o-mini", "auto"));
        RuntimeSettings settings = mock(RuntimeSettings.class);
        when(settings.llm()).thenAnswer(invocation -> current.get());
        DynamicLlmProvider provider = new DynamicLlmProvider(
                settings,
                new ObjectMapper(),
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build());
        assertEquals("mock", provider.id());
        current.set(new LlmProperties("sk-test", "https://api.openai.com/v1", "gpt-4o-mini", "auto"));
        assertEquals("openai-compatible", provider.id());
        current.set(new LlmProperties("sk-test", "https://api.openai.com/v1", "gpt-4o-mini", "mock"));
        assertEquals("mock", provider.id());
    }
}
