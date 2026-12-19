export type NodeType =
  | 'tile'
  | 'note'
  | 'chart'
  | 'album'
  | 'tracker'
  | 'streak'
  | 'board'
  | 'pomodoro';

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

export interface StreakNode extends BaseNode {
  type: 'streak';
  startedAt: number;
  goalDays?: number;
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
}

export type SpaceNode =
  | TileNode
  | NoteNode
  | ChartNode
  | AlbumNode
  | TrackerNode
  | StreakNode
  | BoardNode
  | PomodoroNode;

export interface CoverPreset {
  id: string;
  label: string;
  image: string;
  accent: string;
}
