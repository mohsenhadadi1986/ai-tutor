package com.aitutor.persist;

import java.io.IOException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.aitutor.event.TutorEvent;
import com.aitutor.persist.LessonDtos.LessonDetail;
import com.aitutor.persist.LessonDtos.LessonFile;
import com.aitutor.persist.LessonDtos.LessonSummary;
import com.aitutor.persist.LessonDtos.UserProgress;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LessonStore {
    private static final TypeReference<List<StoredLessonFile>> FILES = new TypeReference<>() {};

    private final LessonSessionRepository sessions;
    private final SessionEventRepository events;
    private final UserProgressRepository progress;
    private final ObjectMapper mapper;

    public LessonStore(
            LessonSessionRepository sessions,
            SessionEventRepository events,
            UserProgressRepository progress,
            ObjectMapper mapper) {
        this.sessions = sessions;
        this.events = events;
        this.progress = progress;
        this.mapper = mapper;
    }

    @Transactional
    public void create(UUID id, String topic) {
        create(id, topic, null);
    }

    @Transactional
    public void create(UUID id, String topic, UUID projectId) {
        if (sessions.existsById(id)) {
            return;
        }
        LessonSessionEntity session = new LessonSessionEntity(id, topic, Instant.now());
        session.setProjectId(projectId);
        sessions.save(session);
    }

    @Transactional
    public void appendEvent(UUID lessonId, int seq, TutorEvent event) {
        if (!sessions.existsById(lessonId)) {
            return;
        }
        events.save(new SessionEventEntity(UUID.randomUUID(), lessonId, seq, write(event)));
        StoredLessonFile file = StoredLessonFile.fromEvent(event);
        if (file != null) {
            upsertFile(lessonId, file);
        }
    }

    @Transactional
    public void upsertFile(UUID lessonId, StoredLessonFile file) {
        if (file == null || file.name() == null || file.name().isBlank()) {
            return;
        }
        LessonSessionEntity session = sessions.findById(lessonId).orElse(null);
        if (session == null) {
            return;
        }
        List<StoredLessonFile> files = readFiles(session.getFilesJson());
        int index = -1;
        for (int i = 0; i < files.size(); i++) {
            if (file.name().equals(files.get(i).name())) {
                index = i;
                break;
            }
        }
        if (index < 0) {
            files.add(file);
        } else {
            StoredLessonFile previous = files.get(index);
            String tutorContent = file.tutorContent();
            if ((tutorContent == null || tutorContent.isBlank()) && previous.tutorContent() != null) {
                tutorContent = previous.tutorContent();
            }
            String origin = keepOrigin(previous.origin(), file.origin());
            files.set(
                    index,
                    new StoredLessonFile(file.name(), file.language(), file.content(), tutorContent, origin));
        }
        session.setFilesJson(write(files));
        sessions.save(session);
    }

    @Transactional
    public void replaceFiles(UUID lessonId, List<StoredLessonFile> files) {
        LessonSessionEntity session = sessions.findById(lessonId).orElse(null);
        if (session == null) {
            return;
        }
        List<StoredLessonFile> clean = new ArrayList<>();
        for (StoredLessonFile file : files) {
            if (file != null && file.name() != null && !file.name().isBlank()) {
                clean.add(file);
            }
        }
        session.setFilesJson(write(clean));
        sessions.save(session);
    }

    @Transactional
    public void addProgress(UUID lessonId, String kind, Object payload) {
        if (!sessions.existsById(lessonId)) {
            return;
        }
        progress.save(new UserProgressEntity(UUID.randomUUID(), lessonId, kind, Instant.now(), write(payload)));
        if (payload instanceof com.aitutor.lesson.LessonSnapshot snapshot) {
            for (var snap : snapshot.files()) {
                upsertFile(lessonId, StoredLessonFile.fromSnap(snap));
            }
        }
    }

    @Transactional(readOnly = true)
    public List<LessonSummary> list() {
        return sessions.findAllByOrderByCreatedAtDesc().stream()
                .map(row -> new LessonSummary(row.getId(), row.getTopic(), row.getCreatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<LessonDetail> detail(UUID id) {
        return sessions.findById(id).map(this::toDetail);
    }

    @Transactional
    public boolean delete(UUID id) {
        if (!sessions.existsById(id)) {
            return false;
        }
        events.deleteByLessonId(id);
        progress.deleteByLessonId(id);
        sessions.deleteById(id);
        return true;
    }

    private LessonDetail toDetail(LessonSessionEntity session) {
        List<TutorEvent> eventList = new ArrayList<>();
        for (SessionEventEntity row : events.findByLessonIdOrderBySeqAsc(session.getId())) {
            eventList.add(read(row.getEventJson(), TutorEvent.class));
        }
        List<LessonFile> files = readFiles(session.getFilesJson()).stream()
                .map(file -> new LessonFile(
                        file.name(),
                        file.language(),
                        file.content(),
                        file.tutorContent(),
                        StoredLessonFile.originOf(file.origin())))
                .toList();
        List<UserProgress> history = new ArrayList<>();
        for (UserProgressEntity row : progress.findByLessonIdOrderByCreatedAtAscIdAsc(session.getId())) {
            history.add(new UserProgress(row.getKind(), row.getCreatedAt(), readTree(row.getPayloadJson())));
        }
        return new LessonDetail(
                session.getId(), session.getTopic(), session.getCreatedAt(), List.copyOf(eventList), files, history);
    }

    private List<StoredLessonFile> readFiles(String json) {
        if (json == null || json.isBlank()) {
            return new ArrayList<>();
        }
        try {
            List<StoredLessonFile> files = mapper.readValue(json, FILES);
            return files == null ? new ArrayList<>() : new ArrayList<>(files);
        } catch (IOException ex) {
            return new ArrayList<>();
        }
    }

    private String write(Object value) {
        try {
            return mapper.writeValueAsString(value);
        } catch (IOException ex) {
            throw new IllegalStateException("Could not serialize lesson data", ex);
        }
    }

    private <T> T read(String json, Class<T> type) {
        try {
            return mapper.readValue(json, type);
        } catch (IOException ex) {
            throw new IllegalStateException("Could not read lesson data", ex);
        }
    }

    private static String keepOrigin(String previous, String next) {
        if ("user".equals(previous) || "project".equals(previous)) {
            return previous;
        }
        return StoredLessonFile.originOf(next);
    }

    private JsonNode readTree(String json) {
        try {
            return mapper.readTree(json == null || json.isBlank() ? "{}" : json);
        } catch (IOException ex) {
            return mapper.nullNode();
        }
    }
}
