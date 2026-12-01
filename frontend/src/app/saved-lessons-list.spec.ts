import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LessonClientService } from './lesson-client.service';
import { SavedLessonsList } from './saved-lessons-list';
import { SavedLessonsService } from './saved-lessons.service';

describe('SavedLessonsList', () => {
  const list = vi.fn();
  const get = vi.fn();
  const remove = vi.fn();
  const sessionOpen = signal(false);

  beforeEach(async () => {
    list.mockReset();
    get.mockReset();
    remove.mockReset();
    sessionOpen.set(false);
    list.mockResolvedValue([
      { id: '1', topic: 'binary search', createdAt: '2026-01-01T00:00:00Z' },
      { id: '2', topic: 'two sum', createdAt: '2026-01-02T00:00:00Z' },
    ]);
    get.mockResolvedValue({
      id: '1',
      topic: 'binary search',
      createdAt: '2026-01-01T00:00:00Z',
      events: [{ id: 's1', type: 'say', text: 'Hello' }],
      files: [{ name: 'main.py', language: 'python', content: 'print(1)' }],
      progress: [],
    });
    remove.mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [SavedLessonsList],
      providers: [
        { provide: SavedLessonsService, useValue: { list, get, delete: remove } },
        { provide: LessonClientService, useValue: { sessionOpen } },
      ],
    }).compileComponents();
  });

  it('shows saved lessons and reopens one', async () => {
    const fixture = TestBed.createComponent(SavedLessonsList);
    const opened: unknown[] = [];
    fixture.componentInstance.opened.subscribe((detail) => opened.push(detail));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('My lessons');
    expect(fixture.nativeElement.textContent).not.toContain('binary search');

    const toggle = fixture.nativeElement.querySelector('button.toggle') as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('binary search');
    expect(text).toContain('two sum');

    const open = fixture.nativeElement.querySelector('button.item') as HTMLButtonElement;
    open.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(get).toHaveBeenCalledWith('1');
    expect(opened).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('Timeline');
    expect(fixture.nativeElement.textContent).toContain('Hello');
  });

  it('replays a lesson from the list', async () => {
    const fixture = TestBed.createComponent(SavedLessonsList);
    const replayed: unknown[] = [];
    fixture.componentInstance.playRequested.subscribe((detail) => replayed.push(detail));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button.toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    const replay = fixture.nativeElement.querySelector('button.replay') as HTMLButtonElement;
    replay.click();
    await fixture.whenStable();
    expect(get).toHaveBeenCalledWith('1');
    expect(replayed).toHaveLength(1);
  });

  it('deletes a lesson from the list', async () => {
    const fixture = TestBed.createComponent(SavedLessonsList);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button.toggle') as HTMLButtonElement).click();
    fixture.detectChanges();

    const del = fixture.nativeElement.querySelector('button.del') as HTMLButtonElement;
    del.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(remove).toHaveBeenCalledWith('1');
    expect(fixture.nativeElement.textContent).not.toContain('binary search');
    expect(fixture.nativeElement.textContent).toContain('two sum');
  });
});
