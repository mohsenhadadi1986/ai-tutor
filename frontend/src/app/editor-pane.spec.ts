import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CodeRunnerService } from './code-runner.service';
import { EditorPane } from './editor-pane';
import { EditorService } from './editor.service';
import { LessonClientService } from './lesson-client.service';
import { OrchestratorService } from './orchestrator.service';

describe('EditorPane', () => {
  const createFile = vi.fn();
  const renameFile = vi.fn();
  const removeFile = vi.fn();
  const files = signal([
    { path: 'main.py', language: 'python', content: 'print(1)', tutorContent: 'print(1)', origin: 'tutor' as const },
    { path: 'notes.py', language: 'python', content: '', tutorContent: '', origin: 'user' as const },
  ]);

  beforeEach(async () => {
    createFile.mockReset();
    renameFile.mockReset();
    removeFile.mockReset();
    await TestBed.configureTestingModule({
      imports: [EditorPane],
      providers: [
        {
          provide: EditorService,
          useValue: {
            attach: vi.fn(),
            file: signal('notes.py'),
            files,
            activePath: signal('notes.py'),
            editable: signal(true),
            typing: signal(false),
            select: vi.fn(),
            onUserEdit: vi.fn(),
            createFile,
            renameFile,
            removeFile,
          },
        },
        {
          provide: CodeRunnerService,
          useValue: { running: signal(false), run: vi.fn() },
        },
        {
          provide: OrchestratorService,
          useValue: {
            playing: signal(false),
            waitingForUser: signal(false),
            studentCanEdit: () => true,
          },
        },
        {
          provide: LessonClientService,
          useValue: { canReview: () => true, review: vi.fn(), pauseForStudent: vi.fn() },
        },
      ],
    }).compileComponents();
  });

  it('shows add, rename, and delete for user files', () => {
    const fixture = TestBed.createComponent(EditorPane);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Files');
    expect(text).toContain('notes.py');
    expect(text).toContain('Rename');
    expect(text).toContain('Delete');
    const file = Array.from(
      fixture.nativeElement.querySelectorAll('button.file') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('notes.py'));
    expect(file?.title).toBe('notes.py');
    expect(fixture.nativeElement.querySelector('button.tree-split')?.getAttribute('aria-label')).toBe(
      'Resize files column',
    );

    const add = fixture.nativeElement.querySelector('button.add') as HTMLButtonElement;
    add.click();
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input[aria-label="New file name"]') as HTMLInputElement;
    input.value = 'extra.js';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(createFile).toHaveBeenCalledWith('extra.js');

    const del = fixture.nativeElement.querySelector('button[aria-label="Delete file"]') as HTMLButtonElement;
    del.click();
    expect(removeFile).toHaveBeenCalledWith('notes.py');
  });
});
