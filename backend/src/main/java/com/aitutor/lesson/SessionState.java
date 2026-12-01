package com.aitutor.lesson;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutionException;

import com.aitutor.event.TutorEvent;
import com.aitutor.project.StudentProject;

public final class SessionState {
    private final String id;
    private final UUID persistedId;
    private final String topic;
    private final StudentProject project;
    private final List<TutorEvent> events = new CopyOnWriteArrayList<>();
    private final Object lock = new Object();
    private StreamCancel cancel = new StreamCancel();
    private CompletableFuture<String> pendingAnswer;

    public SessionState(String id, String topic) {
        this(id, topic, null);
    }

    public SessionState(String id, String topic, StudentProject project) {
        this.id = id;
        this.persistedId = UUID.randomUUID();
        this.topic = topic;
        this.project = project;
    }

    public String id() {
        return id;
    }

    public UUID persistedId() {
        return persistedId;
    }

    public String topic() {
        return topic;
    }

    public StudentProject project() {
        return project;
    }

    public StreamCancel cancel() {
        synchronized (lock) {
            return cancel;
        }
    }

    public StreamCancel beginTurn() {
        synchronized (lock) {
            cancel.cancel();
            finishAnswer(null);
            cancel = new StreamCancel();
            return cancel;
        }
    }

    public void stop() {
        synchronized (lock) {
            cancel.cancel();
            finishAnswer(null);
        }
    }

    public String awaitAnswer() {
        CompletableFuture<String> future;
        synchronized (lock) {
            if (cancel.get()) {
                return null;
            }
            pendingAnswer = new CompletableFuture<>();
            future = pendingAnswer;
        }
        try {
            return future.get();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return null;
        } catch (ExecutionException ex) {
            return null;
        }
    }

    public void completeAnswer(String text) {
        synchronized (lock) {
            finishAnswer(text);
        }
    }

    public List<TutorEvent> events() {
        return events;
    }

    public void add(TutorEvent event) {
        events.add(event);
    }

    private void finishAnswer(String text) {
        if (pendingAnswer != null) {
            pendingAnswer.complete(text);
            pendingAnswer = null;
        }
    }
}
