package com.aitutor.llm;

import java.util.Locale;
import java.util.regex.Pattern;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/** Maps OpenAI-compatible / OpenRouter HTTP errors to a typed, key-free user message. */
public final class LlmErrors {

    public static final String INVALID_KEY = "invalid_key";
    public static final String INSUFFICIENT_CREDIT = "insufficient_credit";
    public static final String MODEL_UNAVAILABLE = "model_unavailable";
    public static final String RATE_LIMIT = "rate_limit";
    public static final String INVALID_FORMAT = "invalid_format";
    public static final String TIMEOUT = "timeout";
    public static final String PROVIDER_ERROR = "provider_error";
    public static final String MODERATION = "moderation";

    public static final String MSG_INVALID_KEY = "Invalid API key";
    public static final String MSG_CREDIT = "Insufficient API credit";
    public static final String MSG_MODEL = "Model unavailable / not found";
    public static final String MSG_RATE = "Rate limit or daily free quota reached, try later";
    public static final String MSG_FORMAT = "Model returned invalid lesson format";
    public static final String MSG_TIMEOUT = "Timeout";
    public static final String MSG_PROVIDER = "The model provider had an error. Try again.";
    public static final String MSG_MODERATION = "This topic was blocked by the model's safety filter.";

    private static final Pattern SECRET =
            Pattern.compile("(?i)(sk-[a-z0-9_\\-|]+|bearer\\s+\\S+|api[_-]?key[=:]\\s*\\S+)");
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private LlmErrors() {}

    public static LlmException fromHttp(int status, String body, String apiKey) {
        String redacted = redact(body, apiKey);
        String lower = redacted.toLowerCase(Locale.ROOT);
        String code = codeFor(status, lower);
        return new LlmException(code, messageFor(code), status);
    }

    public static LlmException fromThrowable(Throwable error, String apiKey) {
        if (error instanceof LlmException llm) {
            return llm;
        }
        String raw = error == null ? "" : String.valueOf(error.getMessage());
        String lower = redact(raw, apiKey).toLowerCase(Locale.ROOT);
        if (lower.contains("timeout") || lower.contains("timed out") || error instanceof java.net.http.HttpTimeoutException) {
            return new LlmException(TIMEOUT, MSG_TIMEOUT);
        }
        if (lower.contains("http 401") || lower.contains("unauthorized")) {
            return new LlmException(INVALID_KEY, MSG_INVALID_KEY, 401);
        }
        if (lower.contains("http 429") || lower.contains("rate")) {
            return new LlmException(RATE_LIMIT, MSG_RATE, 429);
        }
        return new LlmException(PROVIDER_ERROR, MSG_PROVIDER);
    }

    public static String codeFor(int status, String lowerBody) {
        String body = lowerBody == null ? "" : lowerBody;
        if (body.contains("moderation") || body.contains("flagged") || body.contains("safety")) {
            return MODERATION;
        }
        if (status == 401 || body.contains("invalid api key") || body.contains("unauthorized") || body.contains("incorrect api key")) {
            return INVALID_KEY;
        }
        if (status == 402
                || body.contains("insufficient")
                || body.contains("credit")
                || body.contains("payment required")
                || body.contains("can pay for")) {
            return INSUFFICIENT_CREDIT;
        }
        if (status == 429
                || body.contains("rate limit")
                || body.contains("too many requests")
                || body.contains("free-models-per-day")
                || body.contains("quota")) {
            return RATE_LIMIT;
        }
        if (status == 404 || body.contains("model not found") || body.contains("no such model") || body.contains("does not exist")) {
            return MODEL_UNAVAILABLE;
        }
        if (status == 408 || body.contains("timeout") || body.contains("timed out")) {
            return TIMEOUT;
        }
        if (status == 403 && (body.contains("credit") || body.contains("quota") || body.contains("key"))) {
            return body.contains("key") && !body.contains("credit") ? INVALID_KEY : INSUFFICIENT_CREDIT;
        }
        if (status >= 500 || status == 403) {
            return MODEL_UNAVAILABLE;
        }
        if (status > 0 && (status < 200 || status >= 300)) {
            return PROVIDER_ERROR;
        }
        return PROVIDER_ERROR;
    }

    public static String messageFor(String code) {
        return switch (code == null ? "" : code) {
            case INVALID_KEY -> MSG_INVALID_KEY;
            case INSUFFICIENT_CREDIT -> MSG_CREDIT;
            case MODEL_UNAVAILABLE -> MSG_MODEL;
            case RATE_LIMIT -> MSG_RATE;
            case INVALID_FORMAT -> MSG_FORMAT;
            case TIMEOUT -> MSG_TIMEOUT;
            case MODERATION -> MSG_MODERATION;
            default -> MSG_PROVIDER;
        };
    }

    public static String extractErrorText(String body) {
        if (body == null || body.isBlank()) {
            return "";
        }
        try {
            JsonNode node = MAPPER.readTree(body);
            JsonNode error = node.path("error");
            if (error.isTextual()) {
                return error.asText();
            }
            String message = error.path("message").asText("");
            if (!message.isBlank()) {
                return message;
            }
            String msg = node.path("message").asText("");
            return msg.isBlank() ? body : msg;
        } catch (Exception ignored) {
            return body;
        }
    }

    public static String redact(String text, String apiKey) {
        if (text == null) {
            return "";
        }
        String out = text;
        if (apiKey != null && apiKey.length() >= 4) {
            out = out.replace(apiKey, "[redacted]");
        }
        out = SECRET.matcher(out).replaceAll("[redacted]");
        out = out.replace('\n', ' ').replace('\r', ' ');
        if (out.length() > 240) {
            out = out.substring(0, 240);
        }
        if (out.toLowerCase(Locale.ROOT).contains("sk-")) {
            out = SECRET.matcher(out).replaceAll("[redacted]");
        }
        return out;
    }
}
