package com.aitutor.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;

import com.aitutor.event.TutorEvent;
import com.aitutor.lesson.EventStreamParser;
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

        assertEquals(MockLesson.projectLesson("Spring and Angular").size(), events.size());
        assertTrue(events.stream().anyMatch(event -> "java".equals(event.language())));
        assertTrue(events.stream().anyMatch(event -> "typescript".equals(event.language())));
        assertTrue(events.getFirst().text().contains("Spring and Angular"));
    }
}
