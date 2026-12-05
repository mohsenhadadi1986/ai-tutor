import { AudioService, estimateSpeechDurationMs } from './audio.service';
import { wordIndexAtChar } from './word-sync';

class FakeUtterance {
  rate = 1;
  volume = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onboundary: ((event: { name?: string; charIndex: number }) => void) | null = null;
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

  it('highlights the current word from a boundary event and stop ends the utterance', async () => {
    const spoken: FakeUtterance[] = [];
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', {
      speak(utterance: FakeUtterance) {
        spoken.push(utterance);
        utterance.onstart?.();
      },
      cancel() {},
    });

    const audio = new AudioService();
    await audio.ready;
    const handle = audio.speak('Hello from the tutor');
    expect(handle.estimatedDurationMs).toBeGreaterThan(800);
    await handle.started;
    expect(spoken[0]?.text).toBe('Hello from the tutor');
    expect(audio.currentWord()).toBe(0);

    spoken[0].onboundary?.({ name: 'word', charIndex: 6 });
    expect(audio.currentWord()).toBe(wordIndexAtChar(audio.words(), 6));
    expect(audio.words()[audio.currentWord()]?.text).toBe('from');

    audio.stop();
    await handle.finished;
    expect(audio.speaking()).toBe(false);
    expect(audio.currentWord()).toBe(-1);
  });

  it('cancels in-flight browser speech on mute and still finishes on the original timer', async () => {
    const spoken: FakeUtterance[] = [];
    const cancel = vi.fn();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', {
      speak(utterance: FakeUtterance) {
        spoken.push(utterance);
        utterance.onstart?.();
      },
      cancel,
    });
    const audio = new AudioService();
    await audio.ready;
    vi.useFakeTimers();
    const handle = audio.speak('Hello from the tutor');
    await handle.started;
    expect(spoken).toHaveLength(1);
    expect(audio.speaking()).toBe(true);

    audio.setMuted(true);
    expect(cancel).toHaveBeenCalled();
    expect(audio.speaking()).toBe(false);
    expect(spoken[0].onend).toBeNull();

    let finished = false;
    void handle.finished.then(() => {
      finished = true;
    });
    await Promise.resolve();
    expect(finished).toBe(false);
    await vi.advanceTimersByTimeAsync(handle.estimatedDurationMs);
    await handle.finished;
    expect(finished).toBe(true);
    vi.useRealTimers();
  });

  it('skips playback when muted but still finishes', async () => {
    const spoken: string[] = [];
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', {
      speak(utterance: FakeUtterance) {
        spoken.push(utterance.text);
      },
      cancel() {},
    });
    const audio = new AudioService();
    audio.setMuted(true);
    vi.useFakeTimers();
    const handle = audio.speak('Hello from the tutor');
    expect(spoken).toEqual([]);
    await handle.started;
    vi.advanceTimersByTime(handle.estimatedDurationMs);
    await handle.finished;
    vi.useRealTimers();
    expect(audio.speaking()).toBe(false);
  });

  it('plays server audio and maps currentTime to a word', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (!init?.method) {
          return {
            ok: true,
            json: async () => ({ available: true, provider: 'openai-compatible' }),
          };
        }
        return {
          ok: true,
          headers: { get: () => 'audio/mpeg' },
          arrayBuffer: async () => new ArrayBuffer(8),
        };
      }),
    );
    class FakeAudio {
      src = '';
      playbackRate = 1;
      muted = false;
      currentTime = 0;
      duration = 2;
      onloadedmetadata: (() => void) | null = null;
      ontimeupdate: (() => void) | null = null;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play() {
        this.onloadedmetadata?.();
        this.currentTime = 1.2;
        this.ontimeupdate?.();
        return Promise.resolve();
      }
      pause() {}
    }
    vi.stubGlobal('Audio', FakeAudio);
    const audio = new AudioService();
    await audio.ready;
    expect(audio.provider()).toBe('server');
    const handle = audio.speak('one two three four');
    await handle.started;
    expect(audio.currentWord()).toBeGreaterThan(0);
    audio.stop();
    await handle.finished;
  });
});
