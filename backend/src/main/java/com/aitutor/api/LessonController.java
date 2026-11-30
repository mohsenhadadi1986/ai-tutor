package com.aitutor.api;

import java.util.List;
import java.util.UUID;

import com.aitutor.persist.LessonDtos.LessonDetail;
import com.aitutor.persist.LessonDtos.LessonSummary;
import com.aitutor.persist.LessonStore;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/lessons")
public class LessonController {
    private final LessonStore store;

    public LessonController(LessonStore store) {
        this.store = store;
    }

    @GetMapping
    public List<LessonSummary> list() {
        return store.list();
    }

    @GetMapping("/{id}")
    public ResponseEntity<LessonDetail> get(@PathVariable UUID id) {
        return store.detail(id).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        return store.delete(id) ? ResponseEntity.noContent().build() : ResponseEntity.notFound().build();
    }
}
