package com.aitutor.event;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class TutorEventTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void readsTheSharedEventContract() throws Exception {
        String json =
                """
                [
                  {"id":"intro","type":"say","text":"Hello"},
                  {"id":"code","type":"editor_type","parallelWithPrev":true,"language":"python","code":"x = 1","speed":"auto"},
                  {"id":"pace","type":"editor_type","code":"ab","speed":12,"file":"app.ts"},
                  {"id":"mark","type":"highlight","lines":[2,6]}
                ]
                """;

        List<TutorEvent> events = mapper.readValue(json, new TypeReference<>() {});

        assertEquals("say", events.get(0).type());
        assertEquals("Hello", events.get(0).text());
        assertEquals(Boolean.TRUE, events.get(1).parallelWithPrev());
        assertEquals("auto", events.get(1).speed());
        assertEquals(12, events.get(2).speed());
        assertEquals("app.ts", events.get(2).file());
        assertEquals(List.of(2, 6), events.get(3).lines());
    }
}
