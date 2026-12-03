package com.aitutor.llm;

import java.net.http.HttpClient;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(LlmProperties.class)
public class LlmConfig {

    public static LlmProvider select(LlmProperties properties, ObjectMapper mapper, HttpClient client) {
        String provider = properties.provider();
        if ("mock".equals(provider) || ("auto".equals(provider) && !properties.hasApiKey())) {
            return new MockLlmProvider(mapper);
        }
        if (!properties.hasApiKey()) {
            return new MockLlmProvider(mapper);
        }
        return new OpenAiCompatibleLlmProvider(properties, mapper, client);
    }
}
