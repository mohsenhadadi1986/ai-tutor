import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LessonFile } from './lesson-files';
import { SavedLessonDetail, SavedLessonFile, SavedLessonSummary } from './saved-lessons';

@Injectable({ providedIn: 'root' })
export class SavedLessonsService {
  private readonly http = inject(HttpClient);

  list(): Promise<SavedLessonSummary[]> {
    return firstValueFrom(this.http.get<SavedLessonSummary[]>('/api/lessons'));
  }

  get(id: string): Promise<SavedLessonDetail> {
    return firstValueFrom(this.http.get<SavedLessonDetail>(`/api/lessons/${id}`));
  }

  delete(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/api/lessons/${id}`));
  }

  putFiles(id: string, files: SavedLessonFile[]): Promise<void> {
    return firstValueFrom(this.http.put<void>(`/api/lessons/${id}/files`, files));
  }
}

export function toLessonFiles(files: SavedLessonFile[]): LessonFile[] {
  return files.map((file) => ({
    path: file.name,
    language: file.language || 'plaintext',
    content: file.content ?? '',
    tutorContent: file.tutorContent ?? file.content ?? '',
    origin: file.origin === 'user' ? 'user' : 'tutor',
  }));
}
