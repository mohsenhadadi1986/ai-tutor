package com.aitutor.persist;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface SessionEventRepository extends JpaRepository<SessionEventEntity, UUID> {
    List<SessionEventEntity> findByLessonIdOrderBySeqAsc(UUID lessonId);

    void deleteByLessonId(UUID lessonId);
}
