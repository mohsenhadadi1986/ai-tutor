package com.aitutor.lesson;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Map;

import org.junit.jupiter.api.Test;

class LessonProgressTest {

    @Test
    void payloadUsesTypedStages() {
        Map<String, Object> planning = LessonProgress.payload(LessonProgress.PLANNING);
        assertEquals("progress", planning.get("type"));
        assertEquals("Planning...", planning.get("message"));
        assertEquals(12, planning.get("percent"));
        assertEquals("Writing board...", LessonProgress.message(LessonProgress.WRITING_BOARD));
        assertEquals(LessonProgress.WRITING_CODE, LessonProgress.stageForEvent("editor_type"));
        assertEquals(LessonProgress.CHECKING, LessonProgress.stageForEvent("ask_user"));
    }
}
