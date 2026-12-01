package com.aitutor.project;

import java.util.Locale;
import java.util.Set;

/** Path safety, ignore rules, and size caps for imported projects. */
public final class ProjectFilter {
    public static final int MAX_FILES = 80;
    public static final int MAX_FILE_BYTES = 200_000;
    public static final int MAX_TOTAL_BYTES = 2_000_000;
    public static final int MAX_ZIP_BYTES = 5_000_000;
    public static final int MAX_ENTRY_UNCOMPRESSED = 400_000;

    private static final Set<String> IGNORED_DIRS = Set.of(
            "node_modules",
            "target",
            "build",
            "dist",
            ".git",
            ".svn",
            ".idea",
            ".gradle",
            ".next",
            "__pycache__",
            "coverage",
            "vendor",
            "bin",
            "obj",
            "out");

    private static final Set<String> IGNORED_NAMES = Set.of(
            ".ds_store",
            "thumbs.db",
            ".env",
            ".env.local",
            ".env.production",
            "id_rsa",
            "id_ed25519",
            "credentials",
            "credentials.json");

    private static final Set<String> IGNORED_EXT = Set.of(
            "png",
            "jpg",
            "jpeg",
            "gif",
            "webp",
            "ico",
            "pdf",
            "zip",
            "jar",
            "war",
            "class",
            "exe",
            "dll",
            "so",
            "dylib",
            "woff",
            "woff2",
            "ttf",
            "eot",
            "mp3",
            "mp4",
            "wasm",
            "pem",
            "key",
            "p12",
            "jks",
            "pack");

    private ProjectFilter() {}

    public static String sanitizePath(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String cleaned = raw.replace('\\', '/').trim();
        if (cleaned.startsWith("/") || cleaned.matches("^[A-Za-z]:/.*")) {
            return "";
        }
        StringBuilder path = new StringBuilder();
        for (String part : cleaned.split("/")) {
            if (part.isEmpty() || ".".equals(part)) {
                continue;
            }
            if ("..".equals(part)) {
                return "";
            }
            if (path.length() > 0) {
                path.append('/');
            }
            path.append(part);
        }
        return path.toString();
    }

    public static boolean ignored(String path) {
        if (path == null || path.isBlank()) {
            return true;
        }
        String[] parts = path.split("/");
        for (int i = 0; i < parts.length; i++) {
            String part = parts[i];
            if (part.isEmpty()) {
                return true;
            }
            String lower = part.toLowerCase(Locale.ROOT);
            boolean last = i == parts.length - 1;
            if (!last && IGNORED_DIRS.contains(lower)) {
                return true;
            }
            if (last) {
                if (IGNORED_NAMES.contains(lower)) {
                    return true;
                }
                if (lower.startsWith(".env.")) {
                    return true;
                }
                int at = lower.lastIndexOf('.');
                if (at >= 0 && IGNORED_EXT.contains(lower.substring(at + 1))) {
                    return true;
                }
            }
        }
        return false;
    }

    public static boolean binary(byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            return true;
        }
        int n = Math.min(bytes.length, 800);
        for (int i = 0; i < n; i++) {
            if (bytes[i] == 0) {
                return true;
            }
        }
        return false;
    }

    public static String languageOf(String path) {
        String name = path == null ? "" : path.substring(path.lastIndexOf('/') + 1).toLowerCase(Locale.ROOT);
        int at = name.lastIndexOf('.');
        String ext = at >= 0 ? name.substring(at + 1) : "";
        return switch (ext) {
            case "py" -> "python";
            case "java" -> "java";
            case "ts", "tsx" -> "typescript";
            case "js", "mjs", "cjs" -> "javascript";
            case "json" -> "json";
            case "html", "htm" -> "html";
            case "css" -> "css";
            case "md" -> "markdown";
            case "xml" -> "xml";
            case "yml", "yaml" -> "yaml";
            case "sh" -> "shell";
            case "kt" -> "kotlin";
            case "sql" -> "sql";
            default -> "plaintext";
        };
    }

    public static boolean keyFile(String path) {
        if (path == null) {
            return false;
        }
        String name = path.substring(path.lastIndexOf('/') + 1).toLowerCase(Locale.ROOT);
        return "pom.xml".equals(name)
                || "package.json".equals(name)
                || "angular.json".equals(name)
                || "build.gradle".equals(name)
                || "build.gradle.kts".equals(name)
                || "tsconfig.json".equals(name)
                || "application.properties".equals(name)
                || "application.yml".equals(name)
                || "dockerfile".equals(name)
                || "docker-compose.yml".equals(name);
    }
}
