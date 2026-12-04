package com.aitutor.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import com.aitutor.event.TutorEvent;
import com.aitutor.lesson.LessonSnapshot;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class MockLessonTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void defaultLessonIsACoherentPythonHttpApi() {
        List<TutorEvent> events = MockLesson.projectLesson("Python HTTP API");
        assertTrue(events.stream().anyMatch(event -> "python".equals(event.language())));
        assertTrue(events.stream().noneMatch(event -> "java".equals(event.language())));
        assertTrue(events.stream().noneMatch(event -> "typescript".equals(event.language())));
        assertTrue(events.stream().anyMatch(event -> MockLesson.HELLO_FILE.equals(event.file())));
        assertTrue(events.stream().anyMatch(event -> "run".equals(event.type())));
        assertTrue(events.stream().anyMatch(event -> "ask_user".equals(event.type())));
        assertTrue(events.stream().anyMatch(event -> event.code() != null && event.code().contains("/hello")));
        assertTrue(events.stream().anyMatch(event -> event.code() != null && event.code().contains("name=Mohsen")));
        assertTrue(events.getFirst().text().contains("Python HTTP API"));
        assertTrue(events.getFirst().text().contains("/hello endpoint"));
        assertTrue(events.stream().noneMatch(event -> event.code() != null && event.code().contains("two_sum")));
        assertTrue(events.stream()
                .noneMatch(event -> event.file() != null && event.file().contains("GreetingController")));
        assertTrue(events.stream().anyMatch(event -> "hello-run".equals(event.id())));
        assertTrue(events.stream().anyMatch(event -> "harder-run".equals(event.id())));
        assertTrue(events.stream().anyMatch(event -> "new_page".equals(event.mode())));
        assertTrue(events.stream().anyMatch(event -> "draw".equals(event.mode())));
        assertTrue(events.stream().noneMatch(event -> "clear".equals(event.mode())));
        assertTrue(events.stream()
                .anyMatch(event -> "q-name".equals(event.id()) && event.content().contains("/hello?name=Mohsen")));
        assertTrue(events.stream()
                .anyMatch(event -> "q-add".equals(event.id()) && event.content().contains("/add?a=2&b=3")));
        assertTrue(events.stream()
                .filter(event -> "board_write".equals(event.type()))
                .noneMatch(event -> "formula".equals(event.emphasis())
                        && event.content() != null
                        && (event.content().contains("name=Mohsen") || event.content().contains("a=2&b=3"))));
        assertTrue(events.stream()
                .anyMatch(event -> "ask_user".equals(event.type()) && event.text().contains("/time")));
        assertFalse(events.stream()
                .anyMatch(event -> event.code() != null && (event.code().contains("/time") || event.code().contains("/square"))));
    }

    @Test
    void plotTopicDrawsWavefunctionsOnTheBoard() {
        List<TutorEvent> events = MockLesson.projectLesson("draw a graph of psi_n(x)");
        assertTrue(events.stream().anyMatch(event -> "plot".equals(event.mode())));
        assertTrue(events.stream().anyMatch(event -> "draw".equals(event.mode())));
        assertTrue(events.stream().anyMatch(event -> "new_page".equals(event.mode())));
        assertTrue(events.stream().anyMatch(event -> event.content() != null && event.content().contains("sin(pi*x)")));
        assertTrue(events.stream().noneMatch(event -> MockLesson.HELLO_FILE.equals(event.file())));
    }

    @Test
    void javaTopicStillTeachesTheRunnablePythonApi() {
        List<TutorEvent> events = MockLesson.projectLesson("Spring Boot and Angular");
        assertTrue(events.getFirst().text().contains("Spring Boot and Angular"));
        assertTrue(events.getFirst().text().contains("Python"));
        assertTrue(events.stream().noneMatch(event -> "java".equals(event.language())));
        assertTrue(events.stream().anyMatch(event -> "python".equals(event.language())));
        assertTrue(events.stream().anyMatch(event -> MockLesson.HELLO_FILE.equals(event.file())));
    }

    @Test
    void helloApiScriptsPrintStatusAndJson() throws Exception {
        assertPythonOutput(MockLesson.helloApiIntroPython(), "200 OK", "Hello, world!");
        assertPythonOutput(
                MockLesson.helloApiPython(),
                "200 OK",
                "Hello, Mohsen",
                "\"sum\": 5",
                "404 Not Found",
                "unknown path");
    }

    @Test
    void reviewHintsWhenTheExerciseIsMissingAndDoesNotDumpASolution() throws Exception {
        String tutor = MockLesson.helloApiPython();
        String student = tutor.replace("def handle", "def handle  # trying");
        List<TutorEvent> events = MockLesson.reviewCode("Python HTTP API", snapshot(student, tutor));
        assertTrue(events.getFirst().text().toLowerCase().contains("hint"));
        assertTrue(events.stream().noneMatch(event -> event.code() != null));
        assertTrue(events.stream().noneMatch(event -> event.text() != null && event.text().contains("datetime")));
    }

    @Test
    void runResultDescribesActualFiguresAndDoesNotInventAPlot() throws Exception {
        LessonSnapshot snapshot = LessonSnapshot.from(new com.fasterxml.jackson.databind.ObjectMapper()
                .readTree(
                        """
                        {
                          "type":"review",
                          "reason":"run_result",
                          "lastEventId":"hello-run",
                          "lastRun":{
                            "path":"spectrum_plot.py",
                            "status":"ok",
                            "figureCount":1,
                            "stdout":"",
                            "stderr":""
                          }
                        }
                        """));
        List<TutorEvent> events = MockLesson.reviewCode("why is the sky blue", snapshot);
        assertTrue(events.getFirst().text().toLowerCase().contains("figure"));
        assertFalse(events.getFirst().text().toLowerCase().contains("the terminal shows get /hello"));
        assertTrue(events.stream().noneMatch(event -> "hello-out".equals(event.id())));
    }

    @Test
    void runResultOnErrorDoesNotClaimSuccess() {
        assertTrue(MockLesson.describeRun(new LessonSnapshot.LastRun(
                        "spectrum_plot.py", "python", "", "ModuleNotFoundError: No module named 'matplotlib'", "error"))
                .toLowerCase()
                .contains("failed"));
        assertTrue(MockLesson.describeRun(new LessonSnapshot.LastRun(
                        "spectrum_plot.py", "python", "", "", "ok", 0, ""))
                .contains("0 figures"));
    }

    @Test
    void reviewPraisesANewPathWithoutRewritingIt() throws Exception {
        String tutor = MockLesson.helloApiPython();
        String student = tutor.replace(
                "    if path == \"/add\":",
                """
                    if path == "/time":
                        return 200, "OK", {"time": "now"}

                    if path == "/add":
                """);
        List<TutorEvent> events = MockLesson.reviewCode("Python HTTP API", snapshot(student, tutor));
        assertTrue(events.getFirst().text().toLowerCase().contains("nice work"));
        assertTrue(events.stream().anyMatch(event -> "run".equals(event.type())));
        assertTrue(events.stream().noneMatch(event -> "review-code".equals(event.id())));
    }

    private static void assertPythonOutput(String source, String... snippets) throws Exception {
        Path file = Files.createTempFile("hello_api", ".py");
        Files.writeString(file, source);
        Process process = new ProcessBuilder("python3", file.toAbsolutePath().toString())
                .redirectErrorStream(true)
                .start();
        String out = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        assertEquals(0, process.waitFor(), out);
        for (String snippet : snippets) {
            assertTrue(out.contains(snippet), () -> "Missing " + snippet + " in:\n" + out);
        }
    }

    private LessonSnapshot snapshot(String student, String tutor) throws Exception {
        return LessonSnapshot.from(mapper.readTree(
                """
                {
                  "type":"review",
                  "reason":"check",
                  "files":[{
                    "path":"examples/hello_api.py",
                    "language":"python",
                    "content":%s,
                    "tutorContent":%s,
                    "diff":"changed"
                  }]
                }
                """
                        .formatted(mapper.writeValueAsString(student), mapper.writeValueAsString(tutor))));
    }
}
