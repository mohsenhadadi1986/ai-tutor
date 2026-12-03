package com.aitutor.settings;

import java.io.IOException;
import java.time.Duration;
import java.util.Map;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class AdminAuthFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(AdminAuthFilter.class);

    private final AdminProperties properties;
    private final AuthRateLimiter limiter;
    private final ObjectMapper mapper;

    public AdminAuthFilter(AdminProperties properties, AuthRateLimiter limiter, ObjectMapper mapper) {
        this.properties = properties;
        this.limiter = limiter;
        this.mapper = mapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return path == null || !path.startsWith("/api/admin");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (!properties.configured()) {
            reject(response, 503, "Admin access is not configured. Set ADMIN_TOKEN on the server.");
            return;
        }
        String client = clientKey(request);
        Duration window = Duration.ofSeconds(properties.attemptWindowSeconds());
        if (limiter.blocked(client, properties.maxFailedAttempts(), window)) {
            log.warn("admin auth rate-limited");
            reject(response, 429, "Too many failed attempts. Try again later.");
            return;
        }
        String provided = providedToken(request);
        if (!AdminTokens.matches(properties.token(), provided)) {
            limiter.fail(client);
            log.warn("admin auth failed");
            reject(response, 401, "Unauthorized");
            return;
        }
        limiter.success(client);
        chain.doFilter(request, response);
    }

    private static String providedToken(HttpServletRequest request) {
        String header = AdminTokens.bearer(request.getHeader("Authorization"));
        if (!header.isBlank()) {
            return header;
        }
        String named = request.getHeader("X-Admin-Token");
        return named == null ? "" : named.trim();
    }

    static String clientKey(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        String remote = request.getRemoteAddr();
        return remote == null || remote.isBlank() ? "unknown" : remote;
    }

    private void reject(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        mapper.writeValue(response.getWriter(), Map.of("error", message));
    }
}
