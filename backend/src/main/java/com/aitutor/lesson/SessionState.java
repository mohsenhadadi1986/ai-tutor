package com.aitutor.lesson;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import com.aitutor.event.TutorEvent;

public final class SessionState {
    private final String id;
    private final String topic;
    private final StreamCancel cancel = new StreamCancel();
    private final List<TutorEvent> events = new CopyOnWriteArrayList<>();

    public SessionState(String id, String topic) {
        this.id = id;
        this.topic = topic;
    }

    public String id() {
        return id;
    }

    public String topic() {
        return topic;
    }

    public StreamCancel cancel() {
        return cancel;
    }

    public List<TutorEvent> events() {
        return events;
    }

    public void add(TutorEvent event) {
        events.add(event);
    }
}
