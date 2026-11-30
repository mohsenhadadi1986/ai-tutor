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
