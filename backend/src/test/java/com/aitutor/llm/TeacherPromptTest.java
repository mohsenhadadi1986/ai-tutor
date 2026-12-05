package com.aitutor.llm;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;

class TeacherPromptTest {

    @Test
    void asksToTeachOnTheBoardWithFormulasAndEmphasis() {
        String system = TeacherPrompt.SYSTEM.toLowerCase();
        assertTrue(system.contains("never headings-only") || system.contains("headings-only"));
        assertTrue(system.contains("never cram") || system.contains("do not cram"));
        assertTrue(system.contains("emphasis"));
        assertTrue(system.contains("formula"));
        assertTrue(system.contains("definition"));
        assertTrue(system.contains("new_page"));
        assertTrue(system.contains("mode \"clear\"") || system.contains("alias") || system.contains("\"clear\""));
        assertTrue(system.contains("\"draw\"") || system.contains("mode \"draw\"") || system.contains("mode draw"));
        assertTrue(system.contains("e_n") || system.contains("schrodinger") || system.contains("schrödinger"));
        assertTrue(system.contains("parallelwithprev"));
        assertTrue(system.contains("\"plot\"") || system.contains("mode \"plot\"") || system.contains("mode plot"));
        assertTrue(system.contains("wavefunction") || system.contains("graph/plot") || system.contains("draw a graph"));
        assertTrue(system.contains("sqrt(2)*sin"));
        assertFalse(system.contains("under 40 characters"));
        assertTrue(system.contains("energy scale") || system.contains("do not wrap ordinary"));
        assertTrue(system.contains("z-axis"));
    }

    @Test
    void asksForSpokenPaceAndCheckQuestions() {
        String system = TeacherPrompt.SYSTEM.toLowerCase();
        assertTrue(system.contains("short spoken"));
        assertTrue(system.contains("slow down"));
        assertTrue(system.contains("adapt"));
        assertTrue(system.contains("never say") && system.contains("let's continue"));
        assertTrue(system.contains("ask_user"));
    }

    @Test
    void asksForRunAfterPrintableSnippets() {
        String system = TeacherPrompt.SYSTEM.toLowerCase();
        assertTrue(system.contains("run event"));
        assertTrue(system.contains("print") || system.contains("console.log"));
        assertTrue(system.contains("not run java") || system.contains("do not run java"));
        assertTrue(system.contains("numpy"));
        assertTrue(system.contains("matplotlib"));
        assertTrue(system.contains("micropip"));
        assertTrue(system.contains("never claim") || system.contains("do not invent"));
        assertTrue(system.contains("figures"));
        assertTrue(system.contains("follow-up") || system.contains("run_result"));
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

    @Test
    void reviewPromptAsksForHintThenFix() {
        String system = TeacherPrompt.SYSTEM.toLowerCase();
        assertTrue(system.contains("hint"));
        assertTrue(system.contains("now you try") || system.contains("code review"));
        var snapshot = new com.aitutor.lesson.LessonSnapshot(
                "",
                "py-run",
                List.of(new com.aitutor.lesson.LessonSnapshot.FileSnap(
                        "a.py", "python", "print(1", "print(1)", "-print(1)\n+print(1")),
                List.of(),
                List.of(),
                "run_error",
                new com.aitutor.lesson.LessonSnapshot.LastRun("a.py", "python", "", "SyntaxError", "error"),
                "a.py");
        String user = TeacherPrompt.reviewMessage("Spring", snapshot);
        assertTrue(user.contains("run_error"));
        assertTrue(user.contains("SyntaxError"));
        assertTrue(user.contains("Tutor version"));
        assertTrue(user.toLowerCase().contains("hint first"));
        assertTrue(user.contains("figures=0") || user.contains("figures"));
        assertTrue(user.toLowerCase().contains("never claim"));
    }

    @Test
    void projectPromptIncludesIndexAndSelectedSnippets() {
        var files = java.util.List.of(
                new com.aitutor.project.ImportedFile("pom.xml", "xml", "<project/>"),
                new com.aitutor.project.ImportedFile(
                        "src/Hello.java", "java", "class Hello { void greet() {} }"));
        var project = new com.aitutor.project.StudentProject(
                java.util.UUID.randomUUID(),
                "zip",
                "demo",
                com.aitutor.project.ProjectIndexer.index(files, 0),
                files);
        String user = TeacherPrompt.userMessage("teach GreetingController from my code", project);
        assertTrue(user.contains("demo"));
        assertTrue(user.contains("pom.xml"));
        assertTrue(user.contains("src/Hello.java"));
        assertTrue(user.toLowerCase().contains("relevant snippets"));
        assertTrue(TeacherPrompt.SYSTEM.toLowerCase().contains("imported a project"));
    }

    @Test
    void runResultPromptIncludesFigureCountAndForbidsInventingPlots() {
        var snapshot = new com.aitutor.lesson.LessonSnapshot(
                "",
                "plot-run",
                List.of(new com.aitutor.lesson.LessonSnapshot.FileSnap(
                        "spectrum_plot.py", "python", "plt.show()", "", "")),
                List.of(),
                List.of(),
                "run_result",
                new com.aitutor.lesson.LessonSnapshot.LastRun(
                        "spectrum_plot.py",
                        "python",
                        "",
                        "",
                        "ok",
                        1,
                        "status=ok file=spectrum_plot.py figures=1"),
                "spectrum_plot.py");
        String user = TeacherPrompt.reviewMessage("why is the sky blue", snapshot);
        assertTrue(user.contains("figures=1"));
        assertTrue(user.contains("status=ok"));
        assertTrue(user.toLowerCase().contains("never claim"));
        assertTrue(user.toLowerCase().contains("visible plot") || user.contains("figures>=1"));
    }
}
