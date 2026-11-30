package com.aitutor.llm;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;

class TeacherPromptTest {

    @Test
    void asksForShortSeparateBoardWrites() {
        String system = TeacherPrompt.SYSTEM.toLowerCase();
        assertTrue(system.contains("one item each") || system.contains("one short line"));
        assertTrue(system.contains("under 40 characters"));
        assertTrue(system.contains("never cram"));
    }

    @Test
    void asksForRunAfterPrintableSnippets() {
        String system = TeacherPrompt.SYSTEM.toLowerCase();
        assertTrue(system.contains("run event"));
        assertTrue(system.contains("print") || system.contains("console.log"));
        assertTrue(system.contains("not run java") || system.contains("do not run java"));
    }

    @Test
    void followUpIncludesTheQuestionAndSnapshot() {
        var snapshot = new com.aitutor.lesson.LessonSnapshot(
                "why this path?",
                "java-code",
                List.of(new com.aitutor.lesson.LessonSnapshot.FileSnap("Main.java", "java", "class Main {}")),
                List.of(new com.aitutor.lesson.LessonSnapshot.BoardSnap("text", "API")),
                List.of("Here is a tiny controller."));
        String user = TeacherPrompt.followUpMessage("Spring and Angular", snapshot);
        assertTrue(user.contains("why this path?"));
        assertTrue(user.contains("java-code"));
        assertTrue(user.contains("Main.java"));
        assertTrue(user.contains("Here is a tiny controller"));
        assertTrue(user.toLowerCase().contains("continue"));
    }
}
