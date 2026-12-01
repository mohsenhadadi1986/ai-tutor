export type TurnKind = 'listening' | 'speaking' | 'thinking' | 'your-turn' | 'paused' | 'ready';

export interface TurnStatus {
  kind: TurnKind;
  label: string;
}

export interface TurnInputs {
  listening: boolean;
  speaking: boolean;
  typing: boolean;
  playing: boolean;
  sessionOpen: boolean;
  waitingForUser: boolean;
  pausedForStudent: boolean;
}

export function turnStatus(input: TurnInputs): TurnStatus {
  if (input.listening) {
    return { kind: 'listening', label: 'Listening' };
  }
  if (input.waitingForUser) {
    return { kind: 'your-turn', label: 'Your turn' };
  }
  if (input.pausedForStudent) {
    return { kind: 'paused', label: 'Paused' };
  }
  if (input.speaking) {
    return { kind: 'speaking', label: 'Tutor speaking' };
  }
  if (input.playing && input.typing) {
    return { kind: 'speaking', label: 'Tutor speaking' };
  }
  if (input.playing) {
    return { kind: 'thinking', label: 'Thinking' };
  }
  return { kind: 'ready', label: 'Ready' };
}
