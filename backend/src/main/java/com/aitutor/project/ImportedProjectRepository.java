package com.aitutor.project;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ImportedProjectRepository extends JpaRepository<ImportedProjectEntity, UUID> {}
