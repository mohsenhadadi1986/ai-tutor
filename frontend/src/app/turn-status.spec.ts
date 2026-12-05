import { turnStatus } from './turn-status';

const idle = {
  listening: false,
  speaking: false,
  typing: false,
  playing: false,
  sessionOpen: false,
  waitingForUser: false,
  pausedForStudent: false,
};

describe('turnStatus', () => {
  it('prefers listening over other teaching states', () => {
    expect(
      turnStatus({
        ...idle,
        listening: true,
        speaking: true,
        playing: true,
        sessionOpen: true,
      }),
    ).toEqual({ kind: 'listening', label: 'Listening' });
  });

  it('shows your turn while the tutor waits for an answer', () => {
    expect(turnStatus({ ...idle, waitingForUser: true, sessionOpen: true, playing: true })).toEqual({
      kind: 'your-turn',
      label: 'Your turn',
    });
  });

  it('shows paused when the student has taken the editor', () => {
    expect(turnStatus({ ...idle, pausedForStudent: true })).toEqual({ kind: 'paused', label: 'Paused' });
  });

  it('shows tutor speaking while audio or typing is in flight', () => {
    expect(turnStatus({ ...idle, speaking: true, playing: true, sessionOpen: true })).toEqual({
      kind: 'speaking',
      label: 'Tutor speaking',
    });
    expect(turnStatus({ ...idle, typing: true, playing: true, sessionOpen: true })).toEqual({
      kind: 'speaking',
      label: 'Tutor speaking',
    });
  });

  it('shows continuing while the lesson is playing and not waiting for the student', () => {
    expect(turnStatus({ ...idle, playing: true, sessionOpen: true })).toEqual({
      kind: 'continuing',
      label: 'Continuing',
    });
    expect(turnStatus({ ...idle, sessionOpen: true, progressLabel: 'Writing board...' })).toEqual({
      kind: 'thinking',
      label: 'Writing board...',
    });
    expect(turnStatus({ ...idle, sessionOpen: true })).toEqual({ kind: 'ready', label: 'Ready' });
  });

  it('shows ready when nothing is in progress', () => {
    expect(turnStatus(idle)).toEqual({ kind: 'ready', label: 'Ready' });
  });
});
