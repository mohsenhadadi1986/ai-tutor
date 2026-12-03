package com.aitutor.lesson;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.aitutor.event.TutorEvent;

/**
 * Safety net: if a spoken group names a formula that is not on the board, append a formula board_write
 * in the same parallel group so it appears while that line is spoken.
 */
public final class BoardFormulaSync {

    private static final Pattern DOLLAR =
            Pattern.compile("\\$\\$([\\s\\S]+?)\\$\\$|\\$([^$\\n]{1,200})\\$");
    private static final Pattern LATEX_DELIM =
            Pattern.compile("\\\\\\(([\\s\\S]+?)\\\\\\)|\\\\\\[([\\s\\S]+?)\\\\\\]");
    private static final Pattern EQUATION = Pattern.compile(
            "(?<![A-Za-z0-9_?&/=])([A-Za-z\\\\][A-Za-z0-9_\\\\{}|^]*(?:\\([^)]{0,32}\\))?\\s*=\\s*[^.;]{1,180})");
    private static final Pattern COMMUTATOR =
            Pattern.compile("\\[[^\\[\\]]{1,32},\\s*[^\\[\\]]{1,32}\\](?:\\s*=\\s*[^.;]{1,100})?");

    private int nextId = 1;

    public List<TutorEvent> apply(List<TutorEvent> group) {
        if (group == null || group.isEmpty()) {
            return List.of();
        }
        List<String> spoken = new ArrayList<>();
        List<String> board = new ArrayList<>();
        for (TutorEvent event : group) {
            if ("say".equals(event.type()) && event.text() != null) {
                spoken.add(event.text());
            }
            if ("board_write".equals(event.type())
                    && event.content() != null
                    && !pageOrPicture(event.mode())) {
                board.add(event.content());
            }
        }
        if (spoken.isEmpty()) {
            return List.copyOf(group);
        }
        List<TutorEvent> extra = new ArrayList<>();
        for (String line : spoken) {
            for (String formula : extract(line)) {
                if (covered(formula, board)) {
                    continue;
                }
                board.add(formula);
                extra.add(boardFormula(formula));
            }
        }
        if (extra.isEmpty()) {
            return List.copyOf(group);
        }
        List<TutorEvent> out = new ArrayList<>(group.size() + extra.size());
        out.addAll(group);
        out.addAll(extra);
        return List.copyOf(out);
    }

    private static boolean pageOrPicture(String mode) {
        return "clear".equals(mode)
                || "new_page".equals(mode)
                || "plot".equals(mode)
                || "draw".equals(mode)
                || "shape".equals(mode);
    }

    static List<String> extract(String spoken) {
        if (spoken == null || spoken.isBlank()) {
            return List.of();
        }
        List<String> found = new ArrayList<>();
        addMatches(found, DOLLAR.matcher(spoken), 1, 2);
        addMatches(found, LATEX_DELIM.matcher(spoken), 1, 2);
        Matcher equations = EQUATION.matcher(spoken);
        while (equations.find()) {
            addFormula(found, equations.group(1));
        }
        Matcher commutators = COMMUTATOR.matcher(spoken);
        while (commutators.find()) {
            addFormula(found, commutators.group());
        }
        return found;
    }

    static boolean covered(String formula, List<String> board) {
        String want = normalize(formula);
        if (want.length() < 3) {
            return true;
        }
        String lhs = lhs(want);
        for (String item : board) {
            String have = normalize(item);
            if (have.isEmpty()) {
                continue;
            }
            if (have.contains(want) || want.contains(have) && have.length() >= Math.min(8, want.length())) {
                return true;
            }
            if (!lhs.isEmpty() && have.contains("=") && lhs(have).equals(lhs)) {
                return true;
            }
        }
        return false;
    }

    static String normalize(String text) {
        if (text == null) {
            return "";
        }
        String value = text.toLowerCase(Locale.ROOT);
        value = value.replace("\\hbar", "h").replace("hbar", "h").replace("ℏ", "h").replace("ħ", "h");
        value = value.replace("\\pi", "p").replace("π", "p");
        value = value.replaceAll("[\\s$\\\\{}\\[\\]().,;:'\"]+", "");
        return value;
    }

    private TutorEvent boardFormula(String formula) {
        String id = "auto-formula-" + nextId++;
        return new TutorEvent(
                id, "board_write", Boolean.TRUE, null, "text", formula, null, null, null, null, null, BoardEmphasis.FORMULA);
    }

    private static void addMatches(List<String> found, Matcher matcher, int... groups) {
        while (matcher.find()) {
            for (int group : groups) {
                String value = matcher.group(group);
                if (value != null) {
                    addFormula(found, value);
                }
            }
        }
    }

    private static void addFormula(List<String> found, String raw) {
        if (raw == null) {
            return;
        }
        String formula = raw.trim().replaceAll("\\s+", " ");
        if (formula.isEmpty() || formula.length() > 220) {
            return;
        }
        if (!isFormula(formula)) {
            return;
        }
        String key = normalize(formula);
        for (String existing : found) {
            if (normalize(existing).equals(key)) {
                return;
            }
        }
        found.add(formula);
    }

    private static boolean isFormula(String text) {
        if (queryLike(text) || proseAssignment(text)) {
            return false;
        }
        if (BoardTexts.looksLikeMath(text)) {
            return !numericAssignment(text);
        }
        if (text.contains("[") && text.contains(",") && text.contains("]")) {
            return true;
        }
        return false;
    }

    /** Query strings and URL params are not equations, even when they contain '='. */
    static boolean queryLike(String text) {
        if (text == null || text.isBlank()) {
            return false;
        }
        return text.indexOf('?') >= 0
                || text.indexOf('&') >= 0
                || text.startsWith("/")
                || text.matches("(?i).*\\b(?:https?://|www\\.).*");
    }

    /** "name=Mohsen should greet" is English, not math. */
    static boolean proseAssignment(String text) {
        int eq = text.indexOf('=');
        if (eq < 0) {
            return false;
        }
        String rhs = text.substring(eq + 1).trim();
        return rhs.matches("(?i)[A-Za-z][A-Za-z0-9]{0,24}(?:\\s+[A-Za-z][A-Za-z0-9']*){1,12}");
    }

    private static boolean numericAssignment(String text) {
        int eq = text.indexOf('=');
        if (eq < 0) {
            return false;
        }
        String rhs = text.substring(eq + 1).trim();
        return rhs.matches("[0-9.,\\s]+");
    }

    private static String lhs(String normalized) {
        int eq = normalized.indexOf('=');
        return eq <= 0 ? "" : normalized.substring(0, eq);
    }
}
