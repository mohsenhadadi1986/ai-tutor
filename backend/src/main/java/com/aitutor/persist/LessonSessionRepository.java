package com.aitutor.persist;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface LessonSessionRepository extends JpaRepository<LessonSessionEntity, UUID> {
    List<LessonSessionEntity> findAllByOrderByCreatedAtDesc();
}
