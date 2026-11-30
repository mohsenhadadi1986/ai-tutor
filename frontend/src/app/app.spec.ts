import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { EditorService } from './editor.service';
import { LessonClientService } from './lesson-client.service';
import { OrchestratorService } from './orchestrator.service';

describe('App', () => {
  const start = vi.fn();
  const interrupt = vi.fn();

  beforeEach(async () => {
    start.mockReset();
    interrupt.mockReset();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        {
          provide: OrchestratorService,
          useValue: {
            playing: signal(false),
            transcript: signal(''),
          },
        },
        {
          provide: LessonClientService,
          useValue: {
            start,
            interrupt,
            error: signal(''),
            title: signal('Lesson'),
          },
        },
        {
          provide: EditorService,
          useValue: {
            attach: vi.fn(),
            file: signal(''),
            files: signal([]),
            activePath: signal(''),
            select: vi.fn(),
          },
        },
      ],
    }).compileComponents();
  });

  it('asks what the student wants to learn', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Lesson');
    expect(compiled.querySelector('input')?.placeholder).toBe('What do you want to learn?');
  });

  it('starts a backend lesson from the topic form', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'binary search';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    expect(start).toHaveBeenCalledWith('binary search');
  });

  it('shows a download button that stays disabled until there is a lesson', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const download = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Download lesson'));
    expect(download).toBeTruthy();
    expect(download!.disabled).toBe(true);
  });
});
