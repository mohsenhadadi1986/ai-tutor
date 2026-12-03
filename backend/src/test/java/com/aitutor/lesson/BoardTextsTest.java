package com.aitutor.lesson;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;

class BoardTextsTest {

    @Test
    void splitsAJammedOutlineIntoSeparateItems() {
        List<String> items =
                BoardTexts.splitItems(
                        "=== LESSON OUTLINE === 1. What is a BST? (properties, invariants) 2. Insert 3. Search");
        assertEquals("LESSON OUTLINE", items.getFirst());
        assertTrue(items.stream().anyMatch(item -> item.startsWith("1.")));
        assertTrue(items.stream().anyMatch(item -> item.startsWith("2.")));
        assertTrue(items.stream().anyMatch(item -> item.startsWith("3.")));
        assertTrue(items.size() >= 4);
    }

    @Test
    void keepsExplicitNewlines() {
        assertEquals(List.of("left", "right"), BoardTexts.splitItems("left\nright"));
    }

    @Test
    void keepsAFormulaTogether() {
        String formula = "E_n = n^2 \\pi^2 \\hbar^2 / (2 m L^2)";
        assertEquals(List.of(formula), BoardTexts.splitItems(formula));
        assertTrue(BoardTexts.looksLikeMath(formula));
        assertTrue(!BoardTexts.looksLikeMath("=== LESSON OUTLINE === 1. Insert 2. Search"));
        assertTrue(!BoardTexts.looksLikeMath("/hello?name=Mohsen should greet Mohsen"));
        assertTrue(BoardTexts.looksLikeMath("H psi = E psi"));
    }

    @Test
    void stillSplitsNumberedMathSteps() {
        List<String> items = BoardTexts.splitItems("1. H psi = E psi  2. E_n = n^2 pi^2 / (2m L^2)");
        assertTrue(items.size() >= 2);
        assertTrue(items.getFirst().startsWith("1."));
        assertTrue(items.get(1).startsWith("2."));
    }

    @Test
    void doesNotTreatPortNumbersAsListItems() {
        assertEquals(
                List.of("Angular frontend (port 4200) HttpClient JSON"),
                BoardTexts.splitItems("Angular frontend (port 4200) HttpClient JSON"));
        assertEquals(
                List.of("Spring Boot (port 8080) <---> Angular (port 4200) REST API: GET/POST/PUT/DELETE"),
                BoardTexts.splitItems(
                        "Spring Boot (port 8080) <---> Angular (port 4200) REST API: GET/POST/PUT/DELETE"));
    }
}
