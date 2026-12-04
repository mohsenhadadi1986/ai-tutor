import { TestBed } from '@angular/core/testing';
import { ClassroomService } from './classroom.service';
import { TALK_HEIGHT_MIN } from './follow-scroll';

describe('ClassroomService', () => {
  let classroom: ClassroomService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [ClassroomService] });
    classroom = TestBed.inject(ClassroomService);
    classroom.filesCollapsed.set(false);
  });

  it('toggles settings and library without stacking both', () => {
    classroom.toggleSettings();
    expect(classroom.settingsOpen()).toBe(true);
    classroom.toggleLibrary();
    expect(classroom.libraryOpen()).toBe(true);
    expect(classroom.settingsOpen()).toBe(false);
    classroom.toggleSettings();
    expect(classroom.settingsOpen()).toBe(true);
    expect(classroom.libraryOpen()).toBe(false);
  });

  it('maximizes the board or editor and restores the split', () => {
    classroom.maximize('board');
    expect(classroom.stageMax()).toBe('board');
    classroom.maximize('board');
    expect(classroom.stageMax()).toBe('none');
    classroom.maximize('editor');
    expect(classroom.stageMax()).toBe('editor');
    classroom.restore();
    expect(classroom.stageMax()).toBe('none');
  });

  it('tracks fullscreen on the registered host and clears on fullscreenchange', async () => {
    const host = document.createElement('div');
    host.requestFullscreen = vi.fn(() => {
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: host });
      return Promise.resolve();
    }) as HTMLElement['requestFullscreen'];
    document.exitFullscreen = vi.fn(() => {
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    });
    classroom.registerBoard(host);
    await classroom.enterFullscreen('board');
    expect(host.requestFullscreen).toHaveBeenCalled();
    expect(classroom.fullscreen()).toBe('board');
    await classroom.exitFullscreen();
    expect(classroom.fullscreen()).toBe('none');
  });

  it('handles Escape in settings, fullscreen, maximize, then interrupt order', async () => {
    classroom.toggleSettings();
    expect(classroom.handleEscape()).toBe(true);
    expect(classroom.settingsOpen()).toBe(false);

    const host = document.createElement('div');
    host.requestFullscreen = vi.fn(() => Promise.resolve()) as HTMLElement['requestFullscreen'];
    document.exitFullscreen = vi.fn(() => Promise.resolve());
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: host });
    classroom.registerBoard(host);
    classroom.fullscreen.set('board');
    expect(classroom.handleEscape()).toBe(true);
    expect(document.exitFullscreen).toHaveBeenCalled();

    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
    classroom.fullscreen.set('none');
    classroom.maximize('board');
    expect(classroom.handleEscape()).toBe(true);
    expect(classroom.stageMax()).toBe('none');

    expect(classroom.handleEscape()).toBe(false);
  });

  it('resizes the transcript pane and uncollapses it', () => {
    classroom.transcriptMode.set('collapsed');
    classroom.resizeTalk(200, 1080);
    expect(classroom.talkHeight()).toBe(200);
    expect(classroom.transcriptMode()).toBe('compact');
    classroom.resizeTalk(20, 1080);
    expect(classroom.talkHeight()).toBe(TALK_HEIGHT_MIN);
  });
});
