/** Lesson event. The matching Java type is `com.aitutor.event.TutorEvent`. */
export interface TutorEvent {
  id: string;
  type: 'say' | 'board_write' | 'editor_type' | 'highlight' | 'run' | 'ask_user';
  parallelWithPrev?: boolean;
  text?: string;
  mode?: 'text' | 'arrow' | 'box';
  content?: string;
  language?: string;
  code?: string;
  /** "auto" paces typing to the speech estimate. A number is characters per second. */
  speed?: 'auto' | number;
  lines?: number[];
  /** Optional editor path so a lesson can switch files and languages. */
  file?: string;
}
