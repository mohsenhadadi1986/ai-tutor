package com.aitutor.lesson;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Splits jammed outlines into short board items so one long string does not fill the board. */
public final class BoardTexts {

    private static final Pattern HEADING = Pattern.compile("={2,}\\s*([^=]+?)\\s*={2,}");
    private static final Pattern LIST_SPLIT = Pattern.compile("\\s+(?=(?:[1-9]\\d?[.)]\\s+|[-•*]\\s+))");

    private BoardTexts() {}

    public static List<String> splitItems(String content) {
        if (content == null || content.isBlank()) {
            return List.of();
        }
        List<String> items = new ArrayList<>();
        for (String paragraph : content.split("\\R")) {
            items.addAll(splitLine(paragraph.trim()));
        }
        return items.stream().map(String::trim).filter(item -> !item.isEmpty()).toList();
    }

    private static List<String> splitLine(String line) {
        if (line.isEmpty()) {
            return List.of();
        }
        List<String> parts = new ArrayList<>();
        Matcher heading = HEADING.matcher(line);
        int last = 0;
        while (heading.find()) {
            parts.addAll(splitList(line.substring(last, heading.start())));
            parts.add(heading.group(1).trim());
            last = heading.end();
        }
        parts.addAll(splitList(line.substring(last)));
        return parts;
    }

    private static List<String> splitList(String chunk) {
        String trimmed = chunk.trim();
        if (trimmed.isEmpty()) {
            return List.of();
        }
        List<String> parts = new ArrayList<>();
        for (String item : LIST_SPLIT.split(trimmed)) {
            if (!item.isBlank()) {
                parts.add(item.trim());
            }
        }
        return parts;
    }
}
