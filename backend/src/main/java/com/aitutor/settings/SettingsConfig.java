package com.aitutor.settings;

import java.net.http.HttpClient;
import java.time.Duration;

import com.aitutor.llm.LlmConfig;
import com.aitutor.llm.LlmProperties;
import com.aitutor.llm.LlmStartupInfo;
import com.aitutor.tts.TtsConfig;
import com.aitutor.tts.TtsProperties;
import com.aitutor.tts.TtsStartupInfo;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties({AdminProperties.class, SettingsCryptoProperties.class, SttProperties.class})
public class SettingsConfig {

    private static final Logger log = LoggerFactory.getLogger(SettingsConfig.class);

    @Bean
    HttpClient tutorHttpClient() {
        return HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(20))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    @Bean
    ApplicationRunner logExternalServices(RuntimeSettings settings, ObjectMapper mapper, HttpClient tutorHttpClient) {
        return args -> {
            LlmProperties llm = settings.llm();
            TtsProperties tts = settings.tts();
            log.info(LlmStartupInfo.message(llm, LlmConfig.select(llm, mapper, tutorHttpClient).id()));
            log.info(TtsStartupInfo.message(tts, TtsConfig.select(tts, mapper, tutorHttpClient).id()));
        };
    }
}
