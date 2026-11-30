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
    void mockChunksParseIntoAJavaAndAngularLesson() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        EventStreamParser parser = new EventStreamParser(mapper, new TutorEventValidator());
        List<TutorEvent> events = new ArrayList<>();
        new MockLlmProvider(mapper, 17)
                .stream("Spring and Angular", new StreamCancel(), chunk -> events.addAll(parser.push(chunk)));
        events.addAll(parser.finish());

        assertTrue(events.size() >= MockLesson.projectLesson("Spring and Angular").size());
        assertTrue(events.stream().anyMatch(event -> "java".equals(event.language())));
        assertTrue(events.stream().anyMatch(event -> "typescript".equals(event.language())));
        assertTrue(events.stream().anyMatch(event -> "python".equals(event.language())));
        assertTrue(events.stream().anyMatch(event -> "run".equals(event.type())));
        assertTrue(events.getFirst().text().contains("Spring and Angular"));
    }

    @Test
    void followUpAnswersThenContinuesAfterLastEvent() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        EventStreamParser parser = new EventStreamParser(mapper, new TutorEventValidator());
        List<TutorEvent> events = new ArrayList<>();
        LessonSnapshot snapshot = LessonSnapshot.from(mapper.readTree(
                "{\"question\":\"why this mapping?\",\"lastEventId\":\"java-mark\"}"));
        new MockLlmProvider(mapper, 20)
                .followUp("Spring", snapshot, new StreamCancel(), chunk -> events.addAll(parser.push(chunk)));
        events.addAll(parser.finish());

        assertTrue(events.getFirst().text().contains("You asked: why this mapping?"));
        assertTrue(events.stream().anyMatch(event -> "q-board".equals(event.id())));
        assertTrue(events.stream().anyMatch(event -> "py-run".equals(event.id())));
        assertTrue(events.stream().noneMatch(event -> "java-code".equals(event.id())));
    }
}
