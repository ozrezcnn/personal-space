export type NodeType =
  | 'tile'
  | 'note'
  | 'chart'
  | 'album'
  | 'tracker'
  | 'streak'
  | 'board'
  | 'pomodoro'
  | 'deadline'
  | 'activity'
  | 'timer'
  | 'reminder'
  | 'counter';

export interface BaseNode {
  id: string;
  parentId: string | null;
  type: NodeType;
  title: string;
  order: number;
  homeOrder?: number;
  pinned?: boolean;
  pinnedToHome?: boolean;
  pinnedToIsland?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TileNode extends BaseNode {
  type: 'tile';
  coverImage?: string;
  accentColor?: string;
}

export interface NoteImage {
  id: string;
  dataUrl: string;
  createdAt: number;
}

export type NoteBlockType =
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'todo'
  | 'bullet'
  | 'numbered'
  | 'quote'
  | 'callout'
  | 'code'
  | 'divider';

export interface NoteBlock {
  id: string;
  type: NoteBlockType;
  text: string;
  checked?: boolean;
  icon?: string;
}

export interface NoteNode extends BaseNode {
  type: 'note';
  content: string;
  icon?: string;
  isQuickNote?: boolean;
  blocks?: NoteBlock[];
  coverImage?: string;
  images?: NoteImage[];
}

export interface ChartEntry {
  id: string;
  date: string; // YYYY-MM-DD
  value: number;
  note?: string;
}

export interface ChartNode extends BaseNode {
  type: 'chart';
  unit: string;
  goal?: number;
  accentColor?: string;
  entries: ChartEntry[];
}

export interface AlbumPhoto {
  id: string;
  date: string; // YYYY-MM-DD
  dataUrl: string;
  caption?: string;
}

export interface AlbumNode extends BaseNode {
  type: 'album';
  photos: AlbumPhoto[];
}

export interface TrackerEntry {
  id: string;
  timestamp: number;
  note?: string;
}

export interface TrackerNode extends BaseNode {
  type: 'tracker';
  icon?: string;
  accentColor?: string;
  coverImage?: string;
  entries: TrackerEntry[];
}

export interface StreakHistoryEntry {
  id: string;
  startedAt: number;
  endedAt: number;
  note?: string;
}

export type StreakThresholdMode = 'goal' | 'limit';

export interface StreakNode extends BaseNode {
  type: 'streak';
  startedAt: number;
  goalDays?: number;
  thresholdMode?: StreakThresholdMode;
  showOnHomeWhenExceeded?: boolean;
  icon?: string;
  accentColor?: string;
  coverImage?: string;
  history: StreakHistoryEntry[];
}

export type KanbanPriority = 'low' | 'medium' | 'high';

export interface KanbanChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface KanbanColumn {
  id: string;
  title: string;
  color: string;
  wipLimit?: number;
}

export interface KanbanCardItem {
  id: string;
  columnId: string;
  order: number;
  title: string;
  icon?: string;
  description?: string;
  blocks?: NoteBlock[];
  images?: NoteImage[];
  priority?: KanbanPriority;
  tags?: string[];
  dueDate?: string; // YYYY-MM-DD
  coverColor?: string;
  checklist?: KanbanChecklistItem[];
  createdAt: number;
}

export interface BoardNode extends BaseNode {
  type: 'board';
  icon?: string;
  accentColor?: string;
  coverImage?: string;
  columns: KanbanColumn[];
  cards: KanbanCardItem[];
}

export interface PomodoroSession {
  id: string;
  kind: 'focus' | 'break';
  startedAt: number;
  endedAt: number;
  durationMs: number;
}

export interface FocusRule {
  id: string;
  processName?: string; // e.g. 'telegram.exe', 'chrome.exe' (optional = any app)
  keyword?: string; // partial case-insensitive match in window title OR browser URL
}

export interface PomodoroNode extends BaseNode {
  type: 'pomodoro';
  icon?: string;
  accentColor?: string;
  coverImage?: string;
  focusMinutes: number;
  breakMinutes: number;
  mode: 'focus' | 'break';
  status: 'idle' | 'running' | 'paused';
  accumulatedMs: number;
  runStartedAt?: number;
  totalFocusMs: number;
  history: PomodoroSession[];
  trackActiveApps?: boolean;
  trackedApps?: string[];
  trackedRules?: FocusRule[];
  waitingForFocus?: boolean;
  dailyBreakdown?: Record<string, Record<string, number>>; // YYYY-MM-DD -> { sourceLabel: ms }
}

export type DeadlineRepeat =
  | 'none'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'custom_days';

export interface DeadlineCompletionEntry {
  id: string;
  dueAt: number;
  completedAt: number;
  wasOverdue: boolean;
  note?: string;
}

export interface DeadlineNode extends BaseNode {
  type: 'deadline';
  icon?: string;
  accentColor?: string;
  coverImage?: string;
  dueAt: number;
  repeat: DeadlineRepeat;
  customDays?: number;
  completedAt?: number; // set when repeat === 'none' and marked done
  showOnHomeWhenDue?: boolean;
  history: DeadlineCompletionEntry[];
}

export interface ActivityNode extends BaseNode {
  type: 'activity';
  icon?: string;
  accentColor?: string;
  coverImage?: string;
  trackingEnabled: boolean;
  trackedApps: string[];
  trackedRules: FocusRule[];
  totalMs: number;
  dailyMs: Record<string, number>; // YYYY-MM-DD -> ms
  dailyBreakdown?: Record<string, Record<string, number>>; // YYYY-MM-DD -> { sourceLabel: ms }
  lastResetAt?: number;
}

export type TimerMode = 'stopwatch' | 'countdown';

export type TimerSoundId = 'chime' | 'bell' | 'digital' | 'wood' | 'zen';

export interface TimerNode extends BaseNode {
  type: 'timer';
  icon?: string;
  accentColor?: string;
  coverImage?: string;
  mode: TimerMode;
  targetMs: number;
  status: 'idle' | 'running' | 'paused';
  accumulatedMs: number;
  runStartedAt?: number;
  isAlarming?: boolean;
  soundEnabled?: boolean;
  soundId?: TimerSoundId;
  soundVolume?: number;
}

export interface ReminderNode extends BaseNode {
  type: 'reminder';
  icon?: string;
  accentColor?: string;
  coverImage?: string;
  intervalMinutes: number;
  idleThresholdSeconds: number;
  requireActivity: boolean;
  enabled: boolean;
  accumulatedActiveMs: number;
  isAlarming?: boolean;
  isPausedByIdle?: boolean;
  completedCount: number;
  soundEnabled?: boolean;
  soundId?: TimerSoundId;
  soundVolume?: number;
}

export interface CounterNode extends BaseNode {
  type: 'counter';
  icon?: string;
  accentColor?: string;
  coverImage?: string;
  step: number;
  unit: string;
  dailyGoal?: number;
  dailyCounts: Record<string, number>; // YYYY-MM-DD -> value
  reminderEnabled?: boolean;
  reminderIntervalMinutes?: number;
  reminderIdleThresholdSeconds?: number;
  reminderRequireActivity?: boolean;
  reminderAccumulatedMs?: number;
  reminderAlarming?: boolean;
  reminderPausedByIdle?: boolean;
  soundEnabled?: boolean;
  soundId?: TimerSoundId;
  soundVolume?: number;
}

export type SpaceNode =
  | TileNode
  | NoteNode
  | ChartNode
  | AlbumNode
  | TrackerNode
  | StreakNode
  | BoardNode
  | PomodoroNode
  | DeadlineNode
  | ActivityNode
  | TimerNode
  | ReminderNode
  | CounterNode;

export interface CoverPreset {
  id: string;
  label: string;
  image: string;
  accent: string;
}
