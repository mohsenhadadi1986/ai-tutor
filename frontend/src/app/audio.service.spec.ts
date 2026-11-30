import { AudioService, estimateSpeechDurationMs } from './audio.service';

class FakeUtterance {
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public text: string) {}
}

describe('AudioService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('estimates a longer line as a longer speech', () => {
    expect(estimateSpeechDurationMs('Hi')).toBe(800);
    expect(estimateSpeechDurationMs('a'.repeat(140))).toBe(10000);
  });

  it('exposes start and end, and stop ends the utterance', async () => {
    const spoken: string[] = [];
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', {
      speak(utterance: FakeUtterance) {
        spoken.push(utterance.text);
        utterance.onstart?.();
      },
      cancel() {},
    });

    const audio = new AudioService();
    const handle = audio.speak('Hello from the tutor');
    expect(handle.estimatedDurationMs).toBeGreaterThan(800);
    await handle.started;
    expect(spoken).toEqual(['Hello from the tutor']);

    audio.stop();
    await handle.finished;
  });
});
