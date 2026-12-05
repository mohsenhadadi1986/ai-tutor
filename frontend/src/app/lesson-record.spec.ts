import { canRecordTab, recordMimeType, recordTab } from './lesson-record';

describe('lesson record', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('hides recording when getDisplayMedia is missing', () => {
    vi.stubGlobal('navigator', { mediaDevices: {} });
    vi.stubGlobal('MediaRecorder', undefined);
    expect(canRecordTab()).toBe(false);
  });

  it('records a webm blob from the tab capture', async () => {
    const stopTrack = vi.fn();
    const stream = {
      getTracks: () => [{ stop: stopTrack }],
      getVideoTracks: () => [{ addEventListener: vi.fn() }],
    };
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getDisplayMedia: vi.fn(async () => stream),
      },
    });
    class FakeRecorder {
      mimeType = 'video/webm';
      state = 'recording';
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() {}
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['webm'], { type: 'video/webm' }) });
        this.onstop?.();
      }
      static isTypeSupported(type: string) {
        return type.includes('webm');
      }
    }
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    expect(canRecordTab()).toBe(true);
    expect(recordMimeType()).toContain('webm');
    const blob = await recordTab({
      onStart: (stop) => stop(),
    });
    expect(blob).toBeTruthy();
    expect(blob?.type).toContain('webm');
    expect(stopTrack).toHaveBeenCalled();
  });
});
