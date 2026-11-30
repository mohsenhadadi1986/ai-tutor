package com.aitutor.persist;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface UserProgressRepository extends JpaRepository<UserProgressEntity, UUID> {
    List<UserProgressEntity> findByLessonIdOrderByCreatedAtAscIdAsc(UUID lessonId);

    void deleteByLessonId(UUID lessonId);
}
