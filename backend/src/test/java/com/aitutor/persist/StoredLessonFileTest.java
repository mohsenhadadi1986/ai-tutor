package com.aitutor.persist;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import com.aitutor.event.TutorEvent;
import com.aitutor.lesson.LessonSnapshot;
import org.junit.jupiter.api.Test;

class StoredLessonFileTest {

    @Test
    void takesEditorTypeEventsAndIgnoresSpeech() {
        TutorEvent typed = new TutorEvent(
                "e1", "editor_type", null, null, null, null, "python", "print(1)", "auto", null, null);
        StoredLessonFile file = StoredLessonFile.fromEvent(typed);
        assertEquals("main.py", file.name());
        assertEquals("python", file.language());
        assertEquals("print(1)", file.content());
        assertEquals("print(1)", file.tutorContent());
        assertNull(StoredLessonFile.fromEvent(new TutorEvent("s", "say", null, "Hi", null, null, null, null, null, null, null)));
    }

    @Test
    void keepsStudentEditsFromASnapshot() {
        LessonSnapshot.FileSnap snap =
                new LessonSnapshot.FileSnap("main.py", "python", "print(2)", "print(1)", "-print(1)\n+print(2)");
        StoredLessonFile file = StoredLessonFile.fromSnap(snap);
        assertEquals("print(2)", file.content());
        assertEquals("print(1)", file.tutorContent());
        assertEquals("tutor", file.origin());
    }

    @Test
    void keepsUserOriginFromASnapshot() {
        LessonSnapshot.FileSnap snap =
                new LessonSnapshot.FileSnap("notes.py", "python", "print(3)", "print(3)", "", "user");
        StoredLessonFile file = StoredLessonFile.fromSnap(snap);
        assertEquals("user", file.origin());
    }

    @Test
    void keepsProjectOrigin() {
        LessonSnapshot.FileSnap snap =
                new LessonSnapshot.FileSnap("src/Hello.java", "java", "class Hello {}", "class Hello {}", "", "project");
        assertEquals("project", StoredLessonFile.fromSnap(snap).origin());
        assertEquals("project", StoredLessonFile.originOf("project"));
    }
}
