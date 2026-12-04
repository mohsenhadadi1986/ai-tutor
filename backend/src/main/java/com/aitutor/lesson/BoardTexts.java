package com.aitutor.lesson;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Splits jammed outlines into short board items so one long string does not fill the board. */
public final class BoardTexts {

    private static final Pattern HEADING = Pattern.compile("={2,}\\s*([^=]+?)\\s*={2,}");
    private static final Pattern LIST_SPLIT = Pattern.compile("\\s+(?=(?:[1-9]\\d?[.)]\\s+|[-•*]\\s+))");
    private static final Pattern OUTLINE_MARK = Pattern.compile("(?:^|\\s)(?:[1-9]\\d?[.)]\\s+|[-•*]\\s+)");
    private static final Pattern MATH_TOKEN = Pattern.compile(
            "(?i)(?:\\\\[a-z]+|\\$|\\^[A-Za-z0-9{]|[A-Za-z]_[nijkxyz0-9]|ℏ|ħ|π|ψ|σ|∑|∫|√|\\b(?:hbar|psi|pi|omega|sigma|hamiltonian|commutator|eigen(?:value)?|ket|bra)\\b)");
    private static final Pattern PROSE_LABEL =
            Pattern.compile("^[A-Za-z][A-Za-z0-9]*(?:[ \\-][A-Za-z][A-Za-z0-9]*)*$");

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

    /**
     * English labels such as "Energy scale" / "$z-axis$" are not math. KaTeX math
     * mode drops spaces and can misspell hyphenated words.
     */
    public static boolean looksLikeMath(String text) {
        if (text == null || text.isBlank() || looksLikeQuery(text) || isProseLabel(text)) {
            return false;
        }
        String inner = unwrapMathDelimiters(text);
        return MATH_TOKEN.matcher(inner).find() || inner.contains("\\(") || inner.contains("\\[");
    }

    public static boolean isProseLabel(String text) {
        if (text == null || text.isBlank()) {
            return false;
        }
        String inner = unwrapMathDelimiters(text);
        return !inner.isEmpty() && PROSE_LABEL.matcher(inner).matches();
    }

    public static String unwrapMathDelimiters(String text) {
        String value = text == null ? "" : text.trim();
        if ((value.startsWith("$$") && value.endsWith("$$"))
                || (value.startsWith("$") && value.endsWith("$") && value.length() >= 2)) {
            value = value.replaceAll("^\\$+", "").replaceAll("\\$+$", "");
        } else if (value.startsWith("\\(") && value.endsWith("\\)")) {
            value = value.substring(2, value.length() - 2);
        } else if (value.startsWith("\\[") && value.endsWith("\\]")) {
            value = value.substring(2, value.length() - 2);
        }
        return value.trim();
    }

    public static boolean looksLikeQuery(String text) {
        if (text == null || text.isBlank()) {
            return false;
        }
        String trimmed = text.trim();
        return trimmed.indexOf('?') >= 0
                || trimmed.indexOf('&') >= 0
                || trimmed.startsWith("/")
                || trimmed.toLowerCase().contains("http://")
                || trimmed.toLowerCase().contains("https://");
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
        if (keepTogether(trimmed)) {
            return List.of(trimmed);
        }
        List<String> parts = new ArrayList<>();
        for (String item : LIST_SPLIT.split(trimmed)) {
            if (!item.isBlank()) {
                parts.add(item.trim());
            }
        }
        return parts;
    }

    /** A single equation must not be split on {@code 1. } inside the math. Numbered outlines still split. */
    private static boolean keepTogether(String chunk) {
        if (!looksLikeMath(chunk)) {
            return false;
        }
        Matcher marks = OUTLINE_MARK.matcher(chunk);
        int count = 0;
        while (marks.find()) {
            count++;
        }
        return count < 2;
    }
}
