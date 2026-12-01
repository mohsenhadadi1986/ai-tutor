package com.aitutor.project;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class ProjectIndexer {
    private static final Pattern JAVA_TYPE =
            Pattern.compile("^(?:public\\s+|protected\\s+|private\\s+)?(?:abstract\\s+|final\\s+)?(class|interface|enum|record)\\s+(\\w+)", Pattern.MULTILINE);
    private static final Pattern JAVA_METHOD =
            Pattern.compile("^(?:\\s*)(?:public|protected|private)\\s+(?:static\\s+)?[\\w.<>,\\[\\]]+\\s+(\\w+)\\s*\\(", Pattern.MULTILINE);
    private static final Pattern TS_EXPORT =
            Pattern.compile("^(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?(class|function|interface|type|const|enum)\\s+(\\w+)", Pattern.MULTILINE);
    private static final Pattern PY_DEF =
            Pattern.compile("^(?:class|def)\\s+(\\w+)", Pattern.MULTILINE);

    private ProjectIndexer() {}

    public static ProjectIndex index(List<ImportedFile> files, int skipped) {
        List<String> tree = files.stream().map(ImportedFile::path).sorted().toList();
        Set<String> languages = new LinkedHashSet<>();
        List<String> keyFiles = new ArrayList<>();
        List<ProjectIndex.Outline> outlines = new ArrayList<>();
        for (ImportedFile file : files) {
            if (file.language() != null && !"plaintext".equals(file.language())) {
                languages.add(file.language());
            }
            if (ProjectFilter.keyFile(file.path())) {
                keyFiles.add(file.path());
            }
            outlines.addAll(outlinesOf(file));
            if (outlines.size() > 200) {
                outlines = new ArrayList<>(outlines.subList(0, 200));
            }
        }
        return new ProjectIndex(
                tree, List.copyOf(languages), List.copyOf(keyFiles), List.copyOf(outlines), files.size(), skipped);
    }

    static List<ProjectIndex.Outline> outlinesOf(ImportedFile file) {
        String lang = file.language() == null ? "" : file.language().toLowerCase(Locale.ROOT);
        String content = file.content() == null ? "" : file.content();
        List<ProjectIndex.Outline> found = new ArrayList<>();
        if ("java".equals(lang) || "kotlin".equals(lang)) {
            addMatches(found, file.path(), JAVA_TYPE, content, 1, 2);
            addMatches(found, file.path(), JAVA_METHOD, content, 0, 1);
        } else if ("typescript".equals(lang) || "javascript".equals(lang)) {
            addMatches(found, file.path(), TS_EXPORT, content, 1, 2);
        } else if ("python".equals(lang)) {
            Matcher matcher = PY_DEF.matcher(content);
            while (matcher.find() && found.size() < 24) {
                int line = lineOf(content, matcher.start());
                String kind = content.startsWith("class", matcher.start()) ? "class" : "function";
                found.add(new ProjectIndex.Outline(file.path(), kind, matcher.group(1), line));
            }
        }
        return found.size() > 24 ? found.subList(0, 24) : found;
    }

    private static void addMatches(
            List<ProjectIndex.Outline> found,
            String path,
            Pattern pattern,
            String content,
            int kindGroup,
            int nameGroup) {
        Matcher matcher = pattern.matcher(content);
        while (matcher.find() && found.size() < 24) {
            String name = matcher.group(nameGroup);
            if ("if".equals(name) || "for".equals(name) || "while".equals(name) || "switch".equals(name)) {
                continue;
            }
            String kind = kindGroup == 0 ? "function" : matcher.group(kindGroup);
            found.add(new ProjectIndex.Outline(path, kind, name, lineOf(content, matcher.start())));
        }
    }

    private static int lineOf(String content, int index) {
        int line = 1;
        for (int i = 0; i < index && i < content.length(); i++) {
            if (content.charAt(i) == '\n') {
                line++;
            }
        }
        return line;
    }
}
