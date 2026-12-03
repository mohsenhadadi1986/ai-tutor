package com.aitutor.ws;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
@EnableConfigurationProperties(WsProperties.class)
public class WebSocketConfig implements WebSocketConfigurer {
    private final LessonWebSocketHandler lessonHandler;
    private final WsProperties wsProperties;

    public WebSocketConfig(LessonWebSocketHandler lessonHandler, WsProperties wsProperties) {
        this.lessonHandler = lessonHandler;
        this.wsProperties = wsProperties;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(lessonHandler, "/ws/lesson").setAllowedOrigins(wsProperties.origins());
    }
}
