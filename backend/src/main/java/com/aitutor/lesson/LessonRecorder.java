package com.aitutor.lesson;

import com.aitutor.event.TutorEvent;

/** Durable writes for a live lesson. Must never block the WebSocket / stream path. */
public interface LessonRecorder {
    default void started(SessionState state) {}

    default void event(SessionState state, TutorEvent event) {}

    default void progress(SessionState state, String kind, Object payload) {}
}
