export function canRecordTab(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getDisplayMedia &&
    typeof MediaRecorder !== 'undefined'
  );
}

export function recordMimeType(): string {
  if (typeof MediaRecorder === 'undefined') {
    return '';
  }
  const types = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

export async function recordTab(options?: { onStart?: (stop: () => void) => void }): Promise<Blob | null> {
  if (!canRecordTab()) {
    throw new Error('Tab recording is not supported in this browser.');
  }
  const mime = recordMimeType();
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: true,
  });
  const chunks: BlobPart[] = [];
  const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  const stopped = new Promise<Blob | null>((resolve) => {
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };
    recorder.onstop = () => {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      if (chunks.length === 0) {
        resolve(null);
        return;
      }
      resolve(new Blob(chunks, { type: recorder.mimeType || 'video/webm' }));
    };
    recorder.onerror = () => {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      resolve(null);
    };
  });
  const stop = () => {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
  };
  stream.getVideoTracks()[0]?.addEventListener('ended', stop);
  options?.onStart?.(stop);
  recorder.start();
  return stopped;
}
