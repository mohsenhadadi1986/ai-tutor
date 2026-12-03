package com.aitutor.lesson;

import java.util.Locale;
import java.util.Set;

/** Fixed marker palette for {@code board_write.emphasis}. Unknown values become {@code normal}. */
public final class BoardEmphasis {

    public static final String NORMAL = "normal";
    public static final String FORMULA = "formula";
    public static final String DEFINITION = "definition";
    public static final String RESULT = "result";
    public static final String WARNING = "warning";

    public static final Set<String> VALUES = Set.of(NORMAL, FORMULA, DEFINITION, RESULT, WARNING);

    private BoardEmphasis() {}

    public static String normalize(String raw) {
        if (raw == null || raw.isBlank()) {
            return NORMAL;
        }
        String value = raw.trim().toLowerCase(Locale.ROOT);
        return VALUES.contains(value) ? value : NORMAL;
    }
}
