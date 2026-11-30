export interface SavedLessonSummary {
  id: string;
  topic: string;
  createdAt: string;
}

export interface SavedLessonFile {
  name: string;
  language: string;
  content: string;
  tutorContent?: string;
  origin?: string;
}

export interface SavedLessonDetail {
  id: string;
  topic: string;
  createdAt: string;
  events: import('./tutor-event').TutorEvent[];
  files: SavedLessonFile[];
  progress: Array<{ kind: string; createdAt: string; payload: unknown }>;
}
