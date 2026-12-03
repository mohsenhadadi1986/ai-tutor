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

    @Test
    void defaultsUnknownEmphasisAndKeepsALongFormula() throws Exception {
        List<TutorEvent> events = validator.validate(
                mapper.readTree(
                        "{\"id\":\"f\",\"type\":\"board_write\",\"mode\":\"text\",\"emphasis\":\"neon\","
                                + "\"content\":\"$E_n = n^2 \\\\pi^2 \\\\hbar^2 / (2 m L^2)$\"}"));
        assertEquals(1, events.size());
        assertEquals("normal", events.getFirst().emphasis());
        assertTrue(events.getFirst().content().contains("E_n"));
        assertTrue(events.getFirst().content().length() > 20);
    }

    @Test
    void acceptsClearModeWithEmptyContent() throws Exception {
        List<TutorEvent> events =
                validator.validate(mapper.readTree("{\"id\":\"c\",\"type\":\"board_write\",\"mode\":\"clear\"}"));
        assertEquals(1, events.size());
        assertEquals("new_page", events.getFirst().mode());
        assertEquals("normal", events.getFirst().emphasis());
    }

    @Test
    void aliasesNewPageAndDrawAndDropsBadDrawings() throws Exception {
        List<TutorEvent> page =
                validator.validate(mapper.readTree("{\"id\":\"p\",\"type\":\"board_write\",\"mode\":\"new_page\"}"));
        assertEquals("new_page", page.getFirst().mode());

        List<TutorEvent> draw = validator.validate(
                mapper.readTree(
                        "{\"id\":\"d\",\"type\":\"board_write\",\"mode\":\"shape\","
                                + "\"content\":{\"shapes\":[{\"type\":\"arrow\",\"x1\":10,\"y1\":20,\"x2\":80,\"y2\":20}]}}"));
        assertEquals(1, draw.size());
        assertEquals("draw", draw.getFirst().mode());
        assertTrue(draw.getFirst().content().contains("arrow"));

        List<TutorEvent> bad = validator.validate(
                mapper.readTree(
                        "{\"id\":\"d\",\"type\":\"board_write\",\"mode\":\"draw\",\"content\":\"<svg onload=x>\"}"));
        assertTrue(bad.isEmpty());
    }

    @Test
    void acceptsAPlotObjectAndDropsAHostileExpr() throws Exception {
        List<TutorEvent> ok = validator.validate(
                mapper.readTree(
                        "{\"id\":\"p\",\"type\":\"board_write\",\"mode\":\"plot\","
                                + "\"content\":{\"title\":\"well\",\"xMin\":0,\"xMax\":1,"
                                + "\"series\":[{\"expr\":\"sin(pi*x)\",\"color\":\"blue\"}]}}"));
        assertEquals(1, ok.size());
        assertEquals("plot", ok.getFirst().mode());
        assertTrue(ok.getFirst().content().contains("sin(pi*x)"));

        List<TutorEvent> bad = validator.validate(
                mapper.readTree(
                        "{\"id\":\"p\",\"type\":\"board_write\",\"mode\":\"plot\","
                                + "\"content\":{\"xMin\":0,\"xMax\":1,\"series\":[{\"expr\":\"eval(x)\"}]}}"));
        assertTrue(bad.isEmpty());
    }

    @Test
    void acceptsFormulaEmphasis() throws Exception {
        List<TutorEvent> events = validator.validate(
                mapper.readTree(
                        "{\"id\":\"f\",\"type\":\"board_write\",\"content\":\"H psi = E psi\",\"emphasis\":\"formula\"}"));
        assertEquals("formula", events.getFirst().emphasis());
    }
}
