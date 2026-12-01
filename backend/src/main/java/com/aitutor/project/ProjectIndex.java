package com.aitutor.project;

import java.util.List;

public record ProjectIndex(
        List<String> tree,
        List<String> languages,
        List<String> keyFiles,
        List<Outline> outlines,
        int fileCount,
        int skipped) {

    public record Outline(String path, String kind, String name, int line) {}
}
