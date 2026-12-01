CREATE TABLE imported_project (
    id UUID NOT NULL PRIMARY KEY,
    source TEXT NOT NULL,
    label TEXT NOT NULL,
    files_json TEXT NOT NULL,
    index_json TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

ALTER TABLE lesson_session ADD COLUMN project_id UUID;
