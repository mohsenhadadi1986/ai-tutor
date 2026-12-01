package com.aitutor.project;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/** Picks a small set of files/snippets so LLM prompts stay token-efficient. */
public final class SnippetSelector {
    public static final int DEFAULT_BUDGET = 10_000;

    private SnippetSelector() {}

    public static List<ImportedFile> select(StudentProject project, String query) {
        return select(project, query, DEFAULT_BUDGET);
    }

    public static List<ImportedFile> select(StudentProject project, String query, int budgetChars) {
        if (project == null || project.files() == null || project.files().isEmpty()) {
            return List.of();
        }
        String q = query == null ? "" : query.toLowerCase(Locale.ROOT);
        List<Scored> scored = new ArrayList<>();
        for (ImportedFile file : project.files()) {
            scored.add(new Scored(file, score(file, q, project.index())));
        }
        scored.sort(Comparator.comparingInt(Scored::score).reversed());
        List<ImportedFile> picked = new ArrayList<>();
        int used = 0;
        for (Scored item : scored) {
            if (item.score() <= 0 && !picked.isEmpty()) {
                break;
            }
            String snippet = clip(item.file(), q, Math.min(3_500, budgetChars - used));
            if (snippet.isEmpty()) {
                continue;
            }
            used += snippet.length();
            picked.add(new ImportedFile(item.file().path(), item.file().language(), snippet));
            if (picked.size() >= 8 || used >= budgetChars) {
                break;
            }
        }
        return List.copyOf(picked);
    }

    static int score(ImportedFile file, String query, ProjectIndex index) {
        int score = 0;
        String path = file.path() == null ? "" : file.path().toLowerCase(Locale.ROOT);
        if (ProjectFilter.keyFile(file.path())) {
            score += 18;
        }
        String lang = file.language() == null ? "" : file.language();
        if ("java".equals(lang) || "typescript".equals(lang) || "python".equals(lang) || "javascript".equals(lang)) {
            score += 6;
        }
        if (!query.isBlank()) {
            for (String token : query.split("[^a-z0-9]+")) {
                if (token.length() < 3) {
                    continue;
                }
                if (path.contains(token)) {
                    score += 12;
                }
                String content = file.content() == null ? "" : file.content().toLowerCase(Locale.ROOT);
                if (content.contains(token)) {
                    score += 4;
                }
            }
        } else {
            score += 2;
        }
        if (index != null) {
            for (ProjectIndex.Outline outline : index.outlines()) {
                if (file.path().equals(outline.path()) && query.contains(outline.name().toLowerCase(Locale.ROOT))) {
                    score += 10;
                }
            }
        }
        return score;
    }

    static String clip(ImportedFile file, String query, int maxChars) {
        String content = file.content() == null ? "" : file.content();
        if (content.length() <= maxChars) {
            return content;
        }
        int hit = -1;
        if (!query.isBlank()) {
            String lower = content.toLowerCase(Locale.ROOT);
            for (String token : query.split("[^a-z0-9]+")) {
                if (token.length() < 3) {
                    continue;
                }
                int at = lower.indexOf(token);
                if (at >= 0 && (hit < 0 || at < hit)) {
                    hit = at;
                }
            }
        }
        int start = 0;
        if (hit > 400) {
            start = Math.max(0, content.lastIndexOf('\n', hit - 200) + 1);
        }
        int end = Math.min(content.length(), start + maxChars);
        if (end < content.length()) {
            int nl = content.lastIndexOf('\n', end);
            if (nl > start + 200) {
                end = nl;
            }
        }
        String slice = content.substring(start, end);
        return start > 0 ? "// ...\n" + slice : slice;
    }

    private record Scored(ImportedFile file, int score) {}
}
