package com.aitutor.llm;

import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class TeacherPromptTest {

    @Test
    void asksForShortSeparateBoardWrites() {
        String system = TeacherPrompt.SYSTEM.toLowerCase();
        assertTrue(system.contains("one item each") || system.contains("one short line"));
        assertTrue(system.contains("under 40 characters"));
        assertTrue(system.contains("never cram"));
    }
}
