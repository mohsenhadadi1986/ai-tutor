package com.aitutor.llm;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;

import com.aitutor.event.TutorEvent;
import com.aitutor.lesson.EventStreamParser;
import com.aitutor.lesson.LessonSnapshot;
import com.aitutor.lesson.StreamCancel;
import com.aitutor.lesson.TutorEventValidator;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class MockLlmProviderTest {

    @Test
    void mockChunksParseIntoAPythonHttpLesson() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        EventStreamParser parser = new EventStreamParser(mapper, new TutorEventValidator());
        List<TutorEvent> events = new ArrayList<>();
        new MockLlmProvider(mapper, 17)
                .stream("Python HTTP API", new StreamCancel(), chunk -> events.addAll(parser.push(chunk)));
        events.addAll(parser.finish());

        assertTrue(events.size() >= MockLesson.projectLesson("Python HTTP API").size());
        assertTrue(events.stream().anyMatch(event -> "python".equals(event.language())));
        assertTrue(events.stream().noneMatch(event -> "java".equals(event.language())));
        assertTrue(events.stream().noneMatch(event -> "typescript".equals(event.language())));
        assertTrue(events.stream().anyMatch(event -> "run".equals(event.type())));
        assertTrue(events.stream().anyMatch(event -> MockLesson.HELLO_FILE.equals(event.file())));
        assertTrue(events.getFirst().text().contains("Python HTTP API"));
        assertTrue(events.getFirst().text().contains("/hello"));
    }

    @Test
    void followUpAnswersThenContinuesAfterLastEvent() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        EventStreamParser parser = new EventStreamParser(mapper, new TutorEventValidator());
        List<TutorEvent> events = new ArrayList<>();
        LessonSnapshot snapshot = LessonSnapshot.from(mapper.readTree(
                "{\"question\":\"why this path?\",\"lastEventId\":\"hello-mark\"}"));
        new MockLlmProvider(mapper, 20)
                .followUp("Python HTTP API", snapshot, new StreamCancel(), chunk -> events.addAll(parser.push(chunk)));
        events.addAll(parser.finish());

        assertTrue(events.getFirst().text().contains("You asked: why this path?"));
        assertTrue(events.stream().anyMatch(event -> "q-board".equals(event.id())));
        assertTrue(events.stream().anyMatch(event -> "harder-run".equals(event.id())));
        assertTrue(events.stream().noneMatch(event -> "hello-code".equals(event.id())));
    }

    @Test
    void reviewHintsThenTypesAFixForBrokenStudentCode() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        EventStreamParser parser = new EventStreamParser(mapper, new TutorEventValidator());
        List<TutorEvent> events = new ArrayList<>();
        String tutor = MockLesson.helloApiPython();
        String broken = tutor.replace("if path == \"/hello\":", "if False:");
        LessonSnapshot snapshot = LessonSnapshot.from(mapper.readTree(
                """
                {
                  "type":"review",
                  "reason":"check",
                  "files":[{
                    "path":"examples/hello_api.py",
                    "language":"python",
                    "content":%s,
                    "tutorContent":%s,
                    "diff":"-if path == \\"/hello\\":\\n+if False:"
                  }]
                }
                """
                        .formatted(
                                mapper.writeValueAsString(broken), mapper.writeValueAsString(tutor))));
        new MockLlmProvider(mapper, 20)
                .review("Python HTTP API", snapshot, new StreamCancel(), chunk -> events.addAll(parser.push(chunk)));
        events.addAll(parser.finish());

        assertTrue(events.getFirst().text().toLowerCase().contains("hint"));
        assertTrue(events.stream().anyMatch(event -> "review-code".equals(event.id())));
        assertTrue(events.stream().anyMatch(event -> "highlight".equals(event.type())));
        assertTrue(events.stream().anyMatch(event -> "run".equals(event.type())));
        assertTrue(events.stream()
                .anyMatch(event -> event.code() != null && event.code().contains("if path == \"/hello\":")));
        assertTrue(events.stream().noneMatch(event -> event.code() != null && event.code().contains("/time")));
    }

    @Test
    void projectAwareLessonOpensImportedFileAndTypesAChange() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        EventStreamParser parser = new EventStreamParser(mapper, new TutorEventValidator());
        List<TutorEvent> events = new ArrayList<>();
        var files = List.of(
                new com.aitutor.project.ImportedFile("pom.xml", "xml", "<project/>"),
                new com.aitutor.project.ImportedFile(
                        "src/Hello.java", "java", "class Hello {\n  void greet() {}\n}\n"));
        var project = new com.aitutor.project.StudentProject(
                java.util.UUID.randomUUID(),
                "zip",
                "demo",
                com.aitutor.project.ProjectIndexer.index(files, 1),
                files);
        new MockLlmProvider(mapper, 20)
                .stream("explain Hello", project, new StreamCancel(), chunk -> events.addAll(parser.push(chunk)));
        events.addAll(parser.finish());

        assertTrue(events.getFirst().text().contains("demo"));
        assertTrue(events.stream().anyMatch(event -> "src/Hello.java".equals(event.file())));
        assertTrue(events.stream().anyMatch(event -> event.code() != null && event.code().contains("class Hello")));
        assertTrue(events.stream().anyMatch(event -> event.code() != null && event.code().contains("taught:")));
        assertTrue(events.stream().anyMatch(event -> "highlight".equals(event.type())));
        assertTrue(events.stream().anyMatch(event -> "ask_user".equals(event.type())));
    }
}
