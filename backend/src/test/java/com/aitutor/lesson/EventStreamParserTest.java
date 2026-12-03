package com.aitutor.lesson;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;

import com.aitutor.event.TutorEvent;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class EventStreamParserTest {

    private EventStreamParser parser;

    @BeforeEach
    void setUp() {
        parser = new EventStreamParser(new ObjectMapper(), new TutorEventValidator());
    }

    @Test
    void emitsEachObjectAsSoonAsAChunkCompletesIt() {
        List<TutorEvent> first = parser.push("[{\"id\":\"a\",\"type\":\"say\",\"text\":\"Hi\"");
        assertTrue(first.isEmpty());

        List<TutorEvent> second = parser.push("},{\"id\":\"b\",\"type\":\"board_write\",\"mode\":\"text\",\"content\":\"Plan\"}]");
        assertEquals(List.of("a", "b"), ids(second));
        assertEquals("say", second.get(0).type());
        assertEquals("Hi", second.get(0).text());
        assertEquals("board_write", second.get(1).type());
    }

    @Test
    void skipsMalformedAndUnknownEventsAndKeepsGoing() {
        String stream =
                """
                ```json
                [
                  {"id":"keep","type":"say","text":"First"},
                  not-json
                  {"id":"bad-type","type":"dance","text":"nope"},
                  {"type":"say"},
                  {"id":"next","type":"say","text":"Still teaching"}
                ]
                ```
                """;
        List<TutorEvent> events = pushAll(stream, 11);
        assertEquals(List.of("keep", "next"), ids(events));
    }

    @Test
    void repairsMissingIdsAndBoardMode() {
        List<TutorEvent> events =
                parser.push("{\"type\":\"board_write\",\"content\":\"Layers\"}{\"type\":\"highlight\",\"lines\":[\"2\",3]}");
        assertEquals(2, events.size());
        assertEquals("evt-1", events.get(0).id());
        assertEquals("text", events.get(0).mode());
        assertEquals(List.of(2, 3), events.get(1).lines());
    }

    @Test
    void splitsAJammedBoardOutlineIntoSeparateWrites() {
        List<TutorEvent> events =
                parser.push(
                        "{\"id\":\"outline\",\"type\":\"board_write\",\"mode\":\"text\","
                                + "\"content\":\"=== LESSON OUTLINE === 1. What is a BST? (properties, inv) 2. Insert\"}");
        assertTrue(events.size() >= 3);
        assertEquals("LESSON OUTLINE", events.getFirst().content());
        assertTrue(events.get(1).content().startsWith("1."));
        assertTrue(events.get(2).content().startsWith("2."));
        assertEquals("outline-1", events.getFirst().id());
    }

    @Test
    void acceptsARunEventWithOptionalFile() {
        List<TutorEvent> events = parser.push("{\"id\":\"r\",\"type\":\"run\",\"file\":\"main.py\"}");
        assertEquals(1, events.size());
        assertEquals("run", events.getFirst().type());
        assertEquals("main.py", events.getFirst().file());
    }

    @Test
    void acceptsClearAndEmphasisOnBoardWrite() {
        List<TutorEvent> events = parser.push(
                "{\"id\":\"c\",\"type\":\"board_write\",\"mode\":\"clear\"}"
                        + "{\"id\":\"f\",\"type\":\"board_write\",\"mode\":\"text\",\"emphasis\":\"formula\","
                        + "\"content\":\"$H\\\\psi = E\\\\psi$\"}");
        assertEquals("new_page", events.get(0).mode());
        assertEquals("formula", events.get(1).emphasis());
        assertTrue(events.get(1).content().contains("psi"));
    }

    @Test
    void acceptsAPlotBoardWrite() {
        List<TutorEvent> events = parser.push(
                "{\"id\":\"p\",\"type\":\"board_write\",\"mode\":\"plot\","
                        + "\"content\":{\"xMin\":0,\"xMax\":1,\"series\":[{\"expr\":\"sin(pi*x)\"}]}}");
        assertEquals(1, events.size());
        assertEquals("plot", events.getFirst().mode());
        assertTrue(events.getFirst().content().contains("sin(pi*x)"));
    }

    @Test
    void leftoverPartialObjectIsDroppedOnFinish() {
        List<TutorEvent> events = new ArrayList<>();
        events.addAll(parser.push("{\"id\":\"ok\",\"type\":\"say\",\"text\":\"Go\"}{\"id\":\"cut\",\"type\":\"say\",\"te"));
        events.addAll(parser.finish());
        assertEquals(List.of("ok"), ids(events));
    }

    private List<TutorEvent> pushAll(String json, int chunkSize) {
        List<TutorEvent> events = new ArrayList<>();
        for (int i = 0; i < json.length(); i += chunkSize) {
            events.addAll(parser.push(json.substring(i, Math.min(json.length(), i + chunkSize))));
        }
        events.addAll(parser.finish());
        return events;
    }

    private static List<String> ids(List<TutorEvent> events) {
        return events.stream().map(TutorEvent::id).toList();
    }
}
