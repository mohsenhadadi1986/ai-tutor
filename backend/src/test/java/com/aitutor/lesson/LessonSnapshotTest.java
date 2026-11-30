package com.aitutor.lesson;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class LessonSnapshotTest {

    @Test
    void parsesQuestionFilesAndSpokenLines() throws Exception {
        LessonSnapshot snapshot = LessonSnapshot.from(new ObjectMapper()
                .readTree(
                        """
                        {
                          "question": "  why?  ",
                          "lastEventId": "java-intro",
                          "files": [{"path": "a.py", "language": "python", "content": "print(1)"}],
                          "board": [{"mode": "box", "content": "API"}],
                          "spoken": ["one", "two"]
                        }
                        """));
        assertTrue(snapshot.hasQuestion());
        assertEquals("why?", snapshot.question());
        assertEquals("java-intro", snapshot.lastEventId());
        assertEquals("a.py", snapshot.files().getFirst().path());
        assertEquals("box", snapshot.board().getFirst().mode());
        assertEquals(List.of("one", "two"), snapshot.spoken());
    }

    @Test
    void emptyQuestionIsNotAnAsk() {
        assertFalse(LessonSnapshot.from(null).hasQuestion());
    }
}
