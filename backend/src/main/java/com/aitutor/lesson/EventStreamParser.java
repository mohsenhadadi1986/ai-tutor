package com.aitutor.lesson;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import com.aitutor.event.TutorEvent;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Pulls complete JSON objects out of an incremental LLM stream.
 * Malformed objects are skipped. The lesson continues.
 */
public final class EventStreamParser {

    private final ObjectMapper mapper;
    private final TutorEventValidator validator;
    private final StringBuilder buffer = new StringBuilder();

    public EventStreamParser(ObjectMapper mapper, TutorEventValidator validator) {
        this.mapper = mapper;
        this.validator = validator;
    }

    public List<TutorEvent> push(String chunk) {
        if (chunk == null || chunk.isEmpty()) {
            return List.of();
        }
        buffer.append(chunk);
        stripFences();
        return extract(false);
    }

    public List<TutorEvent> finish() {
        stripFences();
        return extract(true);
    }

    private void stripFences() {
        replace("```json", " ");
        replace("```JSON", " ");
        replace("```", " ");
    }

    private void replace(String token, String with) {
        int at;
        while ((at = indexOf(token)) >= 0) {
            buffer.replace(at, at + token.length(), with);
        }
    }

    private int indexOf(String token) {
        return buffer.indexOf(token);
    }

    private List<TutorEvent> extract(boolean finishing) {
        List<TutorEvent> events = new ArrayList<>();
        int cursor = 0;
        while (cursor < buffer.length()) {
            int start = nextObjectStart(cursor);
            if (start < 0) {
                if (finishing) {
                    buffer.setLength(0);
                } else if (cursor > 0) {
                    buffer.delete(0, cursor);
                }
                return events;
            }
            int end = matchingBrace(start);
            if (end < 0) {
                if (start > 0) {
                    buffer.delete(0, start);
                }
                return events;
            }
            String json = buffer.substring(start, end + 1);
            cursor = end + 1;
            parse(json).ifPresent(events::add);
        }
        buffer.delete(0, cursor);
        return events;
    }

    private Optional<TutorEvent> parse(String json) {
        try {
            JsonNode node = mapper.readTree(json);
            return validator.validate(node);
        } catch (JsonProcessingException ignored) {
            return Optional.empty();
        }
    }

    private int nextObjectStart(int from) {
        boolean inString = false;
        boolean escape = false;
        for (int i = from; i < buffer.length(); i++) {
            char c = buffer.charAt(i);
            if (inString) {
                if (escape) {
                    escape = false;
                } else if (c == '\\') {
                    escape = true;
                } else if (c == '"') {
                    inString = false;
                }
                continue;
            }
            if (c == '"') {
                inString = true;
            } else if (c == '{') {
                return i;
            }
        }
        return -1;
    }

    private int matchingBrace(int start) {
        int depth = 0;
        boolean inString = false;
        boolean escape = false;
        for (int i = start; i < buffer.length(); i++) {
            char c = buffer.charAt(i);
            if (inString) {
                if (escape) {
                    escape = false;
                } else if (c == '\\') {
                    escape = true;
                } else if (c == '"') {
                    inString = false;
                }
                continue;
            }
            if (c == '"') {
                inString = true;
            } else if (c == '{') {
                depth++;
            } else if (c == '}') {
                depth--;
                if (depth == 0) {
                    return i;
                }
            }
        }
        return -1;
    }
}
