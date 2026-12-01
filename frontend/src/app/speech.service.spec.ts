import { SpeechRecognizer, SpeechService } from './speech.service';

class FakeRecognizer implements SpeechRecognizer {
  continuous = false;
  interimResults = false;
  lang = '';
  started = false;
  onspeechstart: (() => void) | null = null;
  onresult: SpeechRecognizer['onresult'] = null;
  onerror: SpeechRecognizer['onerror'] = null;
  onend: (() => void) | null = null;

  start(): void {
    this.started = true;
  }

  stop(): void {
    this.started = false;
    this.onend?.();
  }

  abort(): void {
    this.started = false;
    this.onerror?.({ error: 'aborted' });
  }

  speak(text: string, final = true): void {
    this.onspeechstart?.();
    this.onresult?.({
      results: [{ 0: { transcript: text }, isFinal: final, length: 1 }],
    });
  }
}

describe('SpeechService', () => {
  it('resolves the final transcript and notifies speech start', async () => {
    const rec = new FakeRecognizer();
    const starts: number[] = [];
    const speech = new SpeechService(() => rec);
    expect(speech.supported).toBe(true);
    const heard = speech.listen(() => starts.push(1));
    rec.speak('why this mapping?');
    await expect(heard).resolves.toBe('why this mapping?');
    expect(starts).toEqual([1]);
    expect(speech.listening()).toBe(false);
  });

  it('is unsupported when the factory returns null', async () => {
    const speech = new SpeechService(() => null);
    expect(speech.supported).toBe(false);
    await expect(speech.listen()).rejects.toThrow(/not available/);
  });

  it('commits the interim transcript when stop is pressed', async () => {
    const rec = new FakeRecognizer();
    const speech = new SpeechService(() => rec);
    const heard = speech.listen();
    rec.speak('why this mapping?', false);
    expect(speech.transcript()).toBe('why this mapping?');
    speech.stop();
    await expect(heard).resolves.toBe('why this mapping?');
    expect(speech.listening()).toBe(false);
  });
});
