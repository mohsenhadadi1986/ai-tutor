package com.aitutor.llm;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(LlmProperties.class)
public class LlmConfig {

    @Bean
    LlmProvider llmProvider(LlmProperties properties, ObjectMapper mapper) {
        String provider = properties.provider();
        if ("mock".equals(provider) || ("auto".equals(provider) && !properties.hasApiKey())) {
            return new MockLlmProvider(mapper);
        }
        if (!properties.hasApiKey()) {
            return new MockLlmProvider(mapper);
        }
        return new OpenAiCompatibleLlmProvider(properties, mapper);
    }
}
