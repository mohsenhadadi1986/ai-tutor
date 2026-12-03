package com.aitutor.tts;

import java.net.http.HttpClient;
import java.time.Duration;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(TtsProperties.class)
public class TtsConfig {

    static TtsProvider select(TtsProperties properties) {
        return select(properties, new ObjectMapper(), defaultClient());
    }

    static TtsProvider select(TtsProperties properties, ObjectMapper mapper) {
        return select(properties, mapper, defaultClient());
    }

    public static TtsProvider select(TtsProperties properties, ObjectMapper mapper, HttpClient client) {
        String provider = properties.provider();
        if ("none".equals(provider)
                || "browser".equals(provider)
                || ("auto".equals(provider) && !properties.hasApiKey())) {
            return new BrowserTtsProvider();
        }
        if (!properties.hasApiKey()) {
            return new BrowserTtsProvider();
        }
        return new OpenAiCompatibleTtsProvider(properties, mapper, client);
    }

    private static HttpClient defaultClient() {
        return HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(20)).build();
    }
}
