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

    @Test
    void parsesAReviewSnapshotWithDiffAndLastRun() throws Exception {
        LessonSnapshot snapshot = LessonSnapshot.from(new ObjectMapper()
                .readTree(
                        """
                        {
                          "type": "review",
                          "reason": "run_error",
                          "lastEventId": "py-run",
                          "activePath": "examples/two_sum.py",
                          "files": [{
                            "path": "examples/two_sum.py",
                            "language": "python",
                            "content": "print(1",
                            "tutorContent": "print(1)",
                            "diff": "-print(1)\\n+print(1"
                          }],
                          "lastRun": {
                            "path": "examples/two_sum.py",
                            "language": "python",
                            "stdout": "",
                            "stderr": "SyntaxError",
                            "status": "error",
                            "figureCount": 0
                          }
                        }
                        """));
        assertTrue(snapshot.hasReview());
        assertEquals("run_error", snapshot.reason());
        assertEquals("examples/two_sum.py", snapshot.activePath());
        assertTrue(snapshot.files().getFirst().changed());
        assertTrue(snapshot.lastRun().failed());
        assertEquals("SyntaxError", snapshot.lastRun().stderr());
        assertEquals(0, snapshot.lastRun().figureCount());
    }

    @Test
    void parsesFigureCountOnASuccessfulRun() throws Exception {
        LessonSnapshot snapshot = LessonSnapshot.from(new ObjectMapper()
                .readTree(
                        """
                        {
                          "type": "review",
                          "reason": "run_result",
                          "lastRun": {
                            "path": "spectrum_plot.py",
                            "language": "python",
                            "stdout": "",
                            "stderr": "",
                            "status": "ok",
                            "figureCount": 2,
                            "summary": "status=ok file=spectrum_plot.py figures=2"
                          }
                        }
                        """));
        assertTrue(snapshot.hasReview());
        assertEquals("run_result", snapshot.reason());
        assertTrue(snapshot.lastRun().succeeded());
        assertEquals(2, snapshot.lastRun().figureCount());
        assertTrue(snapshot.lastRun().hasFigures());
        assertTrue(snapshot.lastRun().summary().contains("figures=2"));
    }
}
