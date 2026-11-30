package com.aitutor.persist;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import com.aitutor.persist.LessonDtos.LessonFile;
import com.aitutor.event.TutorEvent;
import com.aitutor.lesson.LessonRecorder;
import com.aitutor.lesson.SessionState;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class AsyncLessonRecorder implements LessonRecorder {
    private static final Logger log = LoggerFactory.getLogger(AsyncLessonRecorder.class);

    private final LessonStore store;
    private final ExecutorService writer = Executors.newSingleThreadExecutor(thread -> {
        Thread worker = new Thread(thread, "lesson-persist");
        worker.setDaemon(true);
        return worker;
    });

    public AsyncLessonRecorder(LessonStore store) {
        this.store = store;
    }

    @Override
    public void started(SessionState state) {
        writer.execute(() -> run("start", () -> store.create(state.persistedId(), state.topic())));
    }

    @Override
    public void event(SessionState state, TutorEvent event) {
        int seq = state.events().size();
        writer.execute(() -> run("event", () -> store.appendEvent(state.persistedId(), seq, event)));
    }

    @Override
    public void progress(SessionState state, String kind, Object payload) {
        writer.execute(() -> run("progress", () -> store.addProgress(state.persistedId(), kind, payload)));
    }

    @Override
    public void files(SessionState state, List<LessonFile> files) {
        List<StoredLessonFile> snapshot = files == null
                ? List.of()
                : files.stream().map(StoredLessonFile::fromDto).filter(java.util.Objects::nonNull).toList();
        writer.execute(() -> run("files", () -> store.replaceFiles(state.persistedId(), snapshot)));
    }

    private void run(String action, Runnable task) {
        try {
            task.run();
        } catch (Exception ex) {
            log.warn("Could not persist lesson {}", action, ex);
        }
    }
}
