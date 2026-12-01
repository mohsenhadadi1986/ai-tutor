import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SavedLessonsService, toLessonFiles } from './saved-lessons.service';

describe('SavedLessonsService', () => {
  it('lists, loads, and deletes lessons', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(SavedLessonsService);
    const http = TestBed.inject(HttpTestingController);

    const listed = api.list();
    http.expectOne('/api/lessons').flush([{ id: '1', topic: 'binary search', createdAt: '2026-01-01T00:00:00Z' }]);
    await expect(listed).resolves.toEqual([
      { id: '1', topic: 'binary search', createdAt: '2026-01-01T00:00:00Z' },
    ]);

    const loaded = api.get('1');
    http.expectOne('/api/lessons/1').flush({
      id: '1',
      topic: 'binary search',
      createdAt: '2026-01-01T00:00:00Z',
      events: [],
      files: [{ name: 'main.py', language: 'python', content: 'print(1)' }],
      progress: [],
    });
    await expect(loaded).resolves.toMatchObject({ id: '1', topic: 'binary search' });

    const deleted = api.delete('1');
    http.expectOne('/api/lessons/1').flush(null);
    await deleted;

    const saved = api.putFiles('1', [{ name: 'notes.py', language: 'python', content: 'print(1)', origin: 'user' }]);
    http.expectOne('/api/lessons/1/files').flush(null);
    await saved;
    http.verify();
  });

  it('maps saved files onto editor paths', () => {
    expect(
      toLessonFiles([{ name: 'main.py', language: 'python', content: 'print(2)', tutorContent: 'print(1)' }]),
    ).toEqual([
      { path: 'main.py', language: 'python', content: 'print(2)', tutorContent: 'print(1)', origin: 'tutor' },
    ]);
    expect(toLessonFiles([{ name: 'Hello.java', language: 'java', content: 'class Hello {}', origin: 'project' }])[0].origin)
        .toBe('project');
  });
});
