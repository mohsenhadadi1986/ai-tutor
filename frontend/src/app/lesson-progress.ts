export type LessonStage = 'planning' | 'writing_board' | 'writing_code' | 'checking';

export interface LessonProgress {
  stage: string;
  message: string;
  percent: number;
}

export function progressLabel(stage: string | undefined | null): string {
  switch (stage) {
    case 'writing_board':
      return 'Writing board...';
    case 'writing_code':
      return 'Writing code...';
    case 'checking':
      return 'Checking...';
    default:
      return 'Planning...';
  }
}

export function progressPercent(stage: string | undefined | null): number {
  switch (stage) {
    case 'writing_board':
      return 40;
    case 'writing_code':
      return 70;
    case 'checking':
      return 90;
    default:
      return 12;
  }
}

export function progressFromServer(raw: {
  stage?: string;
  message?: string;
  percent?: number;
}): LessonProgress {
  const stage = raw.stage?.trim() || 'planning';
  const percent = Number.isFinite(raw.percent) ? Number(raw.percent) : progressPercent(stage);
  return {
    stage,
    message: raw.message?.trim() || progressLabel(stage),
    percent: Math.min(100, Math.max(0, percent)),
  };
}

export function elapsedLabel(startedAt: number, now: number): string {
  const sec = Math.max(0, Math.floor((now - startedAt) / 1000));
  return `${sec}s`;
}
