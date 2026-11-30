CREATE TABLE lesson_session (
    id UUID NOT NULL PRIMARY KEY,
    topic TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    files_json TEXT NOT NULL
);

CREATE TABLE session_event (
    id UUID NOT NULL PRIMARY KEY,
    lesson_id UUID NOT NULL REFERENCES lesson_session (id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    event_json TEXT NOT NULL,
    CONSTRAINT session_event_lesson_seq UNIQUE (lesson_id, seq)
);

CREATE INDEX session_event_lesson_idx ON session_event (lesson_id, seq);

CREATE TABLE user_progress (
    id UUID NOT NULL PRIMARY KEY,
    lesson_id UUID NOT NULL REFERENCES lesson_session (id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    payload_json TEXT NOT NULL
);

CREATE INDEX user_progress_lesson_idx ON user_progress (lesson_id, created_at);
