package com.aitutor.lesson;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import com.aitutor.event.TutorEvent;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class TutorEventValidatorTest {

    private final TutorEventValidator validator = new TutorEventValidator();
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void acceptsABareRunEvent() throws Exception {
        List<TutorEvent> events = validator.validate(mapper.readTree("{\"id\":\"r\",\"type\":\"run\"}"));
        assertEquals(1, events.size());
        assertEquals("run", events.getFirst().type());
        assertEquals("r", events.getFirst().id());
    }

    @Test
    void keepsAnOptionalFileOnRun() throws Exception {
        List<TutorEvent> events =
                validator.validate(mapper.readTree("{\"id\":\"r\",\"type\":\"run\",\"file\":\"main.py\"}"));
        assertEquals("main.py", events.getFirst().file());
    }

    @Test
    void skipsUnknownTypes() throws Exception {
        assertTrue(validator.validate(mapper.readTree("{\"id\":\"x\",\"type\":\"explode\"}")).isEmpty());
    }
}
