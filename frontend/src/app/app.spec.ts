import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { EditorService } from './editor.service';
import { twoSumLesson } from './lessons/two-sum';
import { OrchestratorService } from './orchestrator.service';

describe('App', () => {
  const play = vi.fn();
  const interrupt = vi.fn();

  beforeEach(async () => {
    play.mockReset();
    interrupt.mockReset();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        {
          provide: OrchestratorService,
          useValue: {
            play,
            interrupt,
            playing: signal(false),
            transcript: signal(''),
          },
        },
        { provide: EditorService, useValue: { attach: vi.fn() } },
      ],
    }).compileComponents();
  });

  it('offers the Two Sum lesson', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Two Sum');
  });

  it('plays the static lesson from the Play button', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button.play') as HTMLButtonElement;
    button.click();
    expect(play).toHaveBeenCalledWith(twoSumLesson);
    expect(twoSumLesson.map((event) => event.type)).toEqual([
      'say',
      'board_write',
      'editor_type',
      'highlight',
      'board_write',
      'board_write',
    ]);
    expect(twoSumLesson[1].parallelWithPrev).toBe(true);
    expect(twoSumLesson[2].parallelWithPrev).toBe(true);
  });
});
