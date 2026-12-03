package com.aitutor.lesson;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import com.aitutor.event.TutorEvent;
import org.junit.jupiter.api.Test;

class BoardFormulaSyncTest {

    private final BoardFormulaSync sync = new BoardFormulaSync();

    @Test
    void injectsAFormulaFromSpeechWhenTheBoardOmitsIt() {
        List<TutorEvent> group = List.of(say("s", "The energy is E_n = n^2 \\pi^2 \\hbar^2 / (2m L^2)."));
        List<TutorEvent> out = sync.apply(group);
        assertEquals(2, out.size());
        assertEquals("say", out.get(0).type());
        assertEquals("board_write", out.get(1).type());
        assertEquals(Boolean.TRUE, out.get(1).parallelWithPrev());
        assertEquals(BoardEmphasis.FORMULA, out.get(1).emphasis());
        assertTrue(out.get(1).content().contains("E_n"));
        assertTrue(out.get(1).content().contains("="));
    }

    @Test
    void doesNotInjectWhenTheBoardAlreadyHasTheEquation() {
        List<TutorEvent> group = List.of(
                say("s", "So E_n = n^2 \\pi^2 \\hbar^2 / (2m L^2)."),
                board("b", "$E_n = n^2 \\pi^2 \\hbar^2 / (2 m L^2)$"));
        List<TutorEvent> out = sync.apply(group);
        assertEquals(2, out.size());
        assertEquals("b", out.get(1).id());
    }

    @Test
    void ignoresNumericStatusAssignments() {
        List<TutorEvent> group = List.of(say("s", "A successful response has status = 200."));
        assertEquals(1, sync.apply(group).size());
    }

    @Test
    void ignoresQueryStringAssignmentsInSpeech() {
        List<TutorEvent> group =
                List.of(say("s", "Next we read a query string. /hello?name=Mohsen should greet Mohsen."));
        assertEquals(1, sync.apply(group).size());
    }

    @Test
    void ignoresTheFullHttpQueryLessonLine() {
        List<TutorEvent> group = List.of(say(
                "s",
                "Next we read a query string. /hello?name=Mohsen should greet Mohsen. /add?a=2&b=3 should return a sum. Unknown paths stay 404."));
        List<TutorEvent> out = sync.apply(group);
        assertEquals(1, out.size());
        assertTrue(out.stream().noneMatch(event -> "board_write".equals(event.type())));
        assertTrue(BoardFormulaSync.extract(
                        "/hello?name=Mohsen should greet Mohsen. /add?a=2&b=3 should return a sum.")
                .isEmpty());
    }

    @Test
    void extractsDollarAndCommutatorForms() {
        assertTrue(BoardFormulaSync.extract("Write $\\hat{H}\\psi = E\\psi$ on the board.").stream()
                .anyMatch(item -> item.contains("psi") || item.contains("\\psi") || item.contains("H")));
        assertTrue(BoardFormulaSync.extract("The commutator [x, p] = i \\hbar.").stream()
                .anyMatch(item -> item.contains("[x, p]")));
    }

    private static TutorEvent say(String id, String text) {
        return new TutorEvent(id, "say", null, text, null, null, null, null, null, null, null);
    }

    private static TutorEvent board(String id, String content) {
        return new TutorEvent(id, "board_write", Boolean.TRUE, null, "text", content, null, null, null, null, null, "formula");
    }
}
