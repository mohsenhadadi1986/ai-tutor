package com.aitutor.tts;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(TtsProperties.class)
public class TtsConfig {

    private static final Logger log = LoggerFactory.getLogger(TtsConfig.class);

    @Bean
    TtsProvider ttsProvider(TtsProperties properties, ObjectMapper mapper) {
        TtsProvider tts = select(properties, mapper);
        log.info(TtsStartupInfo.message(properties, tts.id()));
        return tts;
    }

    static TtsProvider select(TtsProperties properties) {
        return select(properties, new ObjectMapper());
    }

    static TtsProvider select(TtsProperties properties, ObjectMapper mapper) {
        String provider = properties.provider();
        if ("none".equals(provider)
                || "browser".equals(provider)
                || ("auto".equals(provider) && !properties.hasApiKey())) {
            return new BrowserTtsProvider();
        }
        if (!properties.hasApiKey()) {
            return new BrowserTtsProvider();
        }
        return new OpenAiCompatibleTtsProvider(properties, mapper);
    }
}
