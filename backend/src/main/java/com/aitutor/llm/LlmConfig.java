package com.aitutor.llm;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(LlmProperties.class)
public class LlmConfig {

    private static final Logger log = LoggerFactory.getLogger(LlmConfig.class);

    @Bean
    LlmProvider llmProvider(LlmProperties properties, ObjectMapper mapper) {
        String provider = properties.provider();
        LlmProvider llm;
        if ("mock".equals(provider) || ("auto".equals(provider) && !properties.hasApiKey())) {
            llm = new MockLlmProvider(mapper);
        } else if (!properties.hasApiKey()) {
            llm = new MockLlmProvider(mapper);
        } else {
            llm = new OpenAiCompatibleLlmProvider(properties, mapper);
        }
        log.info(LlmStartupInfo.message(properties, llm.id()));
        return llm;
    }
}
