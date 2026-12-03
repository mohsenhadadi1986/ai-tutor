package com.aitutor.lesson;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import com.aitutor.event.TutorEvent;
import org.junit.jupiter.api.Test;

class EventGroupBufferTest {

    @Test
    void holdsASayUntilTheParallelGroupEndsThenInjectsAFormula() {
        EventGroupBuffer buffer = new EventGroupBuffer();
        TutorEvent say = new TutorEvent(
                "s", "say", null, "Energy levels E_n = n^2 \\pi^2 / (2m L^2).", null, null, null, null, null, null, null);
        assertTrue(buffer.accept(List.of(say)).isEmpty());

        TutorEvent next = new TutorEvent("t", "say", null, "Next idea.", null, null, null, null, null, null, null);
        List<TutorEvent> flushed = buffer.accept(List.of(next));
        assertEquals("s", flushed.getFirst().id());
        assertTrue(flushed.stream().anyMatch(event -> "board_write".equals(event.type())));
        List<TutorEvent> rest = buffer.finish();
        assertEquals("t", rest.getFirst().id());
    }

    @Test
    void flushesAskUserImmediately() {
        EventGroupBuffer buffer = new EventGroupBuffer();
        TutorEvent ask = new TutorEvent("q", "ask_user", null, "Ready?", null, null, null, null, null, null, null);
        List<TutorEvent> out = buffer.accept(List.of(ask));
        assertEquals(List.of("q"), out.stream().map(TutorEvent::id).toList());
        assertTrue(buffer.finish().isEmpty());
    }
}
