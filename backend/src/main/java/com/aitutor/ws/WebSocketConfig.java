package com.aitutor.ws;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {
    private final LessonWebSocketHandler lessonHandler;

    public WebSocketConfig(LessonWebSocketHandler lessonHandler) {
        this.lessonHandler = lessonHandler;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(lessonHandler, "/ws/lesson").setAllowedOriginPatterns("*");
    }
}
