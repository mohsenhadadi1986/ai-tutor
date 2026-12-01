package com.aitutor.project;

import java.net.URI;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Public github.com repo URLs only. */
public final class GitHubProjectUrl {
    private static final Pattern PATH =
            Pattern.compile("^/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\\.git)?(?:/(?:tree|blob)/([^/]+).*)?/?$");

    private GitHubProjectUrl() {}

    public record Repo(String owner, String repo, String branch) {
        public URI archiveUri() {
            return URI.create("https://codeload.github.com/" + owner + "/" + repo + "/zip/refs/heads/" + branch);
        }

        public String label() {
            return owner + "/" + repo;
        }
    }

    public static Repo parse(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ProjectImportException("GitHub URL is required.");
        }
        String trimmed = raw.trim();
        if (trimmed.contains("@") || trimmed.contains("?")) {
            throw new ProjectImportException("That GitHub URL is not allowed.");
        }
        URI uri;
        try {
            uri = URI.create(trimmed);
        } catch (IllegalArgumentException ex) {
            throw new ProjectImportException("That GitHub URL is not allowed.");
        }
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!"https".equals(scheme) || !"github.com".equals(host)) {
            throw new ProjectImportException("Only public github.com HTTPS URLs are allowed.");
        }
        String path = uri.getPath() == null ? "" : uri.getPath();
        Matcher matcher = PATH.matcher(path);
        if (!matcher.matches()) {
            throw new ProjectImportException("Only public github.com HTTPS URLs are allowed.");
        }
        String owner = matcher.group(1);
        String repo = matcher.group(2);
        if (".".equals(owner) || "..".equals(owner) || ".".equals(repo) || "..".equals(repo)) {
            throw new ProjectImportException("That GitHub URL is not allowed.");
        }
        String branch = matcher.group(3);
        if (branch == null || branch.isBlank()) {
            branch = "main";
        }
        return new Repo(owner, repo, branch);
    }
}
