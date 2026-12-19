import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  ChevronRight,
  FolderPlus,
  Home,
  Lock,
  Moon,
  Plus,
  Search,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { INITIAL_NODES } from './data/initialData';
import type {
  ActivityNode,
  AlbumNode,
  BoardNode,
  ChartNode,
  CounterNode,
  DeadlineNode,
  DeadlineRepeat,
  NoteNode,
  PomodoroNode,
  ReminderNode,
  SpaceNode,
  StreakNode,
  StreakThresholdMode,
  TileNode,
  TimerMode,
  TimerNode,
  TimerSoundId,
  TrackerNode,
} from './types';
import { LockScreen } from './components/LockScreen';
import {
  TileCard,
  type TileOverdueInfo,
  type TileRunningTimerInfo,
} from './components/TileCard';
import { NoteCard } from './components/NoteCard';
import { NoteEditor } from './components/NoteEditor';
import { TileModal } from './components/TileModal';
import { NoteBgModal } from './components/NoteBgModal';
import { ChartCard } from './components/ChartCard';
import { ChartEditor } from './components/ChartEditor';
import { CreateChartModal } from './components/CreateChartModal';
import { TrackerCard } from './components/TrackerCard';
import { TrackerModal } from './components/TrackerModal';
import { CreateTrackerModal } from './components/CreateTrackerModal';
import { StreakCard } from './components/StreakCard';
import { StreakModal } from './components/StreakModal';
import { CreateStreakModal } from './components/CreateStreakModal';
import { BoardCard } from './components/BoardCard';
import { BoardEditor } from './components/BoardEditor';
import { PomodoroCard } from './components/PomodoroCard';
import { PomodoroModal } from './components/PomodoroModal';
import { CreatePomodoroModal } from './components/CreatePomodoroModal';
import { DeadlineCard } from './components/DeadlineCard';
import { DeadlineModal } from './components/DeadlineModal';
import { CreateDeadlineModal } from './components/CreateDeadlineModal';
import { ActivityCard, type ActivityPatch } from './components/ActivityCard';
import { ActivityModal } from './components/ActivityModal';
import { CreateActivityModal } from './components/CreateActivityModal';
import { TimerCard } from './components/TimerCard';
import { TimerModal } from './components/TimerModal';
import { CreateTimerModal } from './components/CreateTimerModal';
import {
  checkTimerTickCompletion,
  playTimerSound,
  type TimerPatch,
} from './utils/timerActions';
import { ReminderCard } from './components/ReminderCard';
import { ReminderModal } from './components/ReminderModal';
import { CreateReminderModal } from './components/CreateReminderModal';
import {
  playReminderSound,
  type ReminderPatch,
} from './utils/reminderActions';
import { CounterCard, type CounterPatch } from './components/CounterCard';
import { CounterModal } from './components/CounterModal';
import { CreateCounterModal } from './components/CreateCounterModal';
import type {
  AppLimitAlertInfo,
  QuickTimerState,
} from './components/IslandContent';
import type { QuickCaptureSubmitPayload } from './components/QuickCaptureApp';
import {
  getPomodoroSoundSettings,
  playPomodoroSound,
} from './utils/pomodoroSound';
import { getSystemIdleMs } from './utils/userActivity';
import {
  acknowledgeAppLimit,
  checkAppLimitStatus,
  flushGlobalAppUsage,
  formatAppLimitLabel,
  initGlobalAppUsage,
  matchesAppLimitRule,
  recordGlobalAppTick,
} from './utils/globalAppUsage';
import { toLocalDateKey } from './utils/relativeTime';
import { DynamicIsland } from './components/DynamicIsland';
import type {
  IslandActionPayload,
  IslandSyncPayload,
} from './components/IslandOverlayApp';
import { emit, listen } from '@tauri-apps/api/event';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  getTrackedSourceLabel,
  isFocusMatched,
  useFocusTrackerState,
} from './utils/focusTracker';
import {
  createPausePatch,
  createStartPatch,
} from './utils/pomodoroActions';
import { AddItemCard } from './components/AddItemCard';
import { CreateWidgetModal } from './components/CreateWidgetModal';
import { DailySummaryModal } from './components/DailySummaryModal';
import { AlbumCard } from './components/AlbumCard';
import { AlbumEditor } from './components/AlbumEditor';
import { ConfirmModal } from './components/ConfirmModal';
import { SortableCard } from './components/SortableCard';
import { BackupModal } from './components/BackupModal';
import {
  clearStoredVault,
  decryptVault,
  deriveAesKey,
  encryptNodes,
  fromBase64,
  generateSaltBase64,
  loadStoredVault,
  saveStoredVault,
  toBase64,
  type EncryptedVault,
} from './utils/crypto';
import {
  clearAllBlobs,
  collectReferencedBlobIds,
  decryptBytes,
  encryptBytes,
  loadRawBlob,
  migrateNodesToBlobs,
  pruneUnusedBlobs,
  saveRawBlob,
  setActiveBlobKey,
} from './utils/blobStore';

const THEME_KEY = 'personal-space-theme-v1';

const createId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const sortNodes = <T extends SpaceNode>(items: T[]): T[] =>
  [...items].sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    const orderDiff = (a.order ?? 0) - (b.order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return a.createdAt - b.createdAt;
  });

type DragScope = 'tile' | 'item' | 'home';

export function App() {
  const [isLocked, setIsLocked] = useState(true);
  const [vaultChecked, setVaultChecked] = useState(false);
  const [hasVault, setHasVault] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionCrypto, setSessionCrypto] = useState<{
    key: CryptoKey;
    salt: string;
  } | null>(null);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [nodes, setNodes] = useState<Record<string, SpaceNode>>({});
  const [backupModalOpen, setBackupModalOpen] = useState(false);

  const [currentTileId, setCurrentTileId] = useState<string | null>(null);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [activeChartId, setActiveChartId] = useState<string | null>(null);
  const [activeAlbumId, setActiveAlbumId] = useState<string | null>(null);
  const [activeTrackerId, setActiveTrackerId] = useState<string | null>(null);
  const [activeStreakId, setActiveStreakId] = useState<string | null>(null);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [activePomodoroId, setActivePomodoroId] = useState<string | null>(null);
  const [activeDeadlineId, setActiveDeadlineId] = useState<string | null>(null);
  const [activeActivityId, setActiveActivityId] = useState<string | null>(null);
  const [activeTimerId, setActiveTimerId] = useState<string | null>(null);
  const [activeReminderId, setActiveReminderId] = useState<string | null>(null);
  const [activeCounterId, setActiveCounterId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [tileModalState, setTileModalState] = useState<{
    open: boolean;
    editingTile: TileNode | null;
  }>({ open: false, editingTile: null });
  const [noteBgTarget, setNoteBgTarget] = useState<
    | NoteNode
    | TrackerNode
    | StreakNode
    | BoardNode
    | PomodoroNode
    | DeadlineNode
    | ActivityNode
    | TimerNode
    | ReminderNode
    | CounterNode
    | null
  >(null);
  const [chartModalOpen, setChartModalOpen] = useState(false);
  const [trackerModalOpen, setTrackerModalOpen] = useState(false);
  const [streakModalOpen, setStreakModalOpen] = useState(false);
  const [pomodoroModalOpen, setPomodoroModalOpen] = useState(false);
  const [deadlineModalOpen, setDeadlineModalOpen] = useState(false);
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [timerModalOpen, setTimerModalOpen] = useState(false);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [counterModalOpen, setCounterModalOpen] = useState(false);
  const [widgetPickerOpen, setWidgetPickerOpen] = useState(false);
  const [dailySummaryOpen, setDailySummaryOpen] = useState(false);
  const [appLimitAlert, setAppLimitAlert] = useState<AppLimitAlertInfo | null>(
    null
  );
  const [quickTimer, setQuickTimer] = useState<QuickTimerState | null>(null);
  const [clockTick, setClockTick] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setClockTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const [confirmDeleteNodeId, setConfirmDeleteNodeId] = useState<string | null>(
    null
  );

  const [activeDragNode, setActiveDragNode] = useState<{
    scope: DragScope;
    node: SpaceNode;
  } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    loadStoredVault().then((vault) => {
      if (!active) return;
      setHasVault(Boolean(vault));
      setVaultChecked(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const saveTimerRef = useRef<number | null>(null);
  const latestLimitAlertRef = useRef<AppLimitAlertInfo | null>(null);
  latestLimitAlertRef.current = appLimitAlert;
  const latestQuickTimerRef = useRef<QuickTimerState | null>(null);
  latestQuickTimerRef.current = quickTimer;
  const latestStateRef = useRef({
    nodes,
    isLocked,
    sessionCrypto,
  });
  latestStateRef.current = { nodes, isLocked, sessionCrypto };

  useEffect(() => {
    if (isLocked || !sessionCrypto) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      encryptNodes(sessionCrypto.key, sessionCrypto.salt, nodes).then((vault) => {
        void saveStoredVault(vault);
      });
    }, 600);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [nodes, isLocked, sessionCrypto]);

  const flushVaultSave = async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const cur = latestStateRef.current;
    if (!cur.isLocked && cur.sessionCrypto) {
      const vault = await encryptNodes(
        cur.sessionCrypto.key,
        cur.sessionCrypto.salt,
        cur.nodes
      );
      await saveStoredVault(vault);
    }
  };

  const getPathLabel = (parentId: string | null): string | undefined => {
    if (!parentId) return undefined;
    const parts: string[] = [];
    let cursor: string | null = parentId;
    const visited = new Set<string>();
    while (cursor && nodes[cursor] && !visited.has(cursor)) {
      visited.add(cursor);
      parts.unshift(nodes[cursor].title);
      cursor = nodes[cursor].parentId;
    }
    return parts.length > 0 ? parts.join(' › ') : undefined;
  };

  const breadcrumbs = useMemo(() => {
    const trail: TileNode[] = [];
    const activeId =
      activeNoteId || activeChartId || activeAlbumId || activeBoardId;
    const activeParentId =
      activeId && nodes[activeId] ? nodes[activeId].parentId : currentTileId;
    let cursor = activeParentId;
    const visited = new Set<string>();
    while (cursor && nodes[cursor] && !visited.has(cursor)) {
      visited.add(cursor);
      const node = nodes[cursor];
      if (node.type === 'tile') {
        trail.unshift(node);
      }
      cursor = node.parentId;
    }
    return trail;
  }, [currentTileId, activeNoteId, activeChartId, activeAlbumId, activeBoardId, nodes]);

  const isAutoHomeStreak = (node: SpaceNode, nowMs: number) => {
    if (node.type !== 'streak') return false;
    if (node.thresholdMode !== 'limit') return false;
    if (node.showOnHomeWhenExceeded === false) return false;
    if (!node.goalDays || node.goalDays <= 0) return false;
    return nowMs - node.startedAt >= node.goalDays * 24 * 60 * 60 * 1000;
  };

  const isAutoHomeDeadline = (node: SpaceNode, nowMs: number) => {
    if (node.type !== 'deadline') return false;
    if (node.showOnHomeWhenDue === false) return false;
    const isOneOffDone = node.repeat === 'none' && Boolean(node.completedAt);
    if (isOneOffDone) return false;
    return nowMs >= node.dueAt;
  };

  const pinnedHomeItems = useMemo(() => {
    if (currentTileId !== null || searchQuery.trim()) return [];
    return Object.values(nodes)
      .filter(
        (n) =>
          n.parentId !== null &&
          (Boolean(n.pinnedToHome) ||
            isAutoHomeStreak(n, clockTick) ||
            isAutoHomeDeadline(n, clockTick))
      )
      .sort((a, b) => {
        const homeDiff = (a.homeOrder ?? 0) - (b.homeOrder ?? 0);
        if (homeDiff !== 0) return homeDiff;
        return a.createdAt - b.createdAt;
      });
  }, [nodes, currentTileId, searchQuery, clockTick]);

  const childCounts = useMemo(() => {
    const counts: Record<string, { tiles: number; notes: number; charts: number }> =
      {};
    for (const node of Object.values(nodes)) {
      if (!node.parentId) continue;
      if (!counts[node.parentId]) {
        counts[node.parentId] = { tiles: 0, notes: 0, charts: 0 };
      }
      if (node.type === 'tile') counts[node.parentId].tiles += 1;
      else if (node.type === 'chart') counts[node.parentId].charts += 1;
      else counts[node.parentId].notes += 1;
    }
    return counts;
  }, [nodes]);

  const activeTileTimers = useMemo(() => {
    const map: Record<string, TileRunningTimerInfo> = {};
    for (const node of Object.values(nodes)) {
      if (node.type !== 'pomodoro' || node.status !== 'running') continue;
      const color =
        node.mode === 'break' ? '#fb923c' : node.accentColor || '#34d399';
      let cursor = node.parentId;
      const visited = new Set<string>();
      while (cursor && nodes[cursor] && !visited.has(cursor)) {
        visited.add(cursor);
        const existing = map[cursor];
        if (!existing) {
          map[cursor] = {
            color,
            mode: node.mode,
            title: node.title,
            count: 1,
          };
        } else {
          existing.count += 1;
        }
        cursor = nodes[cursor].parentId;
      }
    }
    return map;
  }, [nodes]);

  const overdueTileDeadlines = useMemo(() => {
    const map: Record<string, TileOverdueInfo> = {};
    for (const node of Object.values(nodes)) {
      if (node.type !== 'deadline') continue;
      const isOneOffDone =
        node.repeat === 'none' && Boolean(node.completedAt);
      if (isOneOffDone || node.dueAt > clockTick) continue;

      let cursor = node.parentId;
      const visited = new Set<string>();
      while (cursor && nodes[cursor] && !visited.has(cursor)) {
        visited.add(cursor);
        const existing = map[cursor];
        if (!existing) {
          map[cursor] = { count: 1, title: node.title };
        } else {
          existing.count += 1;
        }
        cursor = nodes[cursor].parentId;
      }
    }
    return map;
  }, [clockTick, nodes]);

  const { visibleTiles, visibleItems } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const allNodes = Object.values(nodes);

    const filtered = q
      ? allNodes.filter((node) => {
          if (node.title.toLowerCase().includes(q)) return true;
          if (node.type === 'note' && node.content.toLowerCase().includes(q)) {
            return true;
          }
          if (
            node.type === 'board' &&
            node.cards.some(
              (c) =>
                c.title.toLowerCase().includes(q) ||
                c.tags?.some((t) => t.toLowerCase().includes(q))
            )
          ) {
            return true;
          }
          return false;
        })
      : allNodes.filter((node) => node.parentId === currentTileId);

    const tiles = sortNodes(
      filtered.filter((n): n is TileNode => n.type === 'tile')
    );

    const items = sortNodes(
      filtered.filter(
        (
          n
        ): n is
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
          | CounterNode => n.type !== 'tile'
      )
    );

    return { visibleTiles: tiles, visibleItems: items };
  }, [nodes, currentTileId, searchQuery]);

  const activeNote =
    activeNoteId && nodes[activeNoteId]?.type === 'note'
      ? (nodes[activeNoteId] as NoteNode)
      : null;

  const activeChart =
    activeChartId && nodes[activeChartId]?.type === 'chart'
      ? (nodes[activeChartId] as ChartNode)
      : null;

  const activeAlbum =
    activeAlbumId && nodes[activeAlbumId]?.type === 'album'
      ? (nodes[activeAlbumId] as AlbumNode)
      : null;

  const activeTracker =
    activeTrackerId && nodes[activeTrackerId]?.type === 'tracker'
      ? (nodes[activeTrackerId] as TrackerNode)
      : null;

  const activeStreak =
    activeStreakId && nodes[activeStreakId]?.type === 'streak'
      ? (nodes[activeStreakId] as StreakNode)
      : null;

  const activeBoard =
    activeBoardId && nodes[activeBoardId]?.type === 'board'
      ? (nodes[activeBoardId] as BoardNode)
      : null;

  const activePomodoro =
    activePomodoroId && nodes[activePomodoroId]?.type === 'pomodoro'
      ? (nodes[activePomodoroId] as PomodoroNode)
      : null;

  const activeDeadline =
    activeDeadlineId && nodes[activeDeadlineId]?.type === 'deadline'
      ? (nodes[activeDeadlineId] as DeadlineNode)
      : null;

  const activeActivity =
    activeActivityId && nodes[activeActivityId]?.type === 'activity'
      ? (nodes[activeActivityId] as ActivityNode)
      : null;

  const activeTimer =
    activeTimerId && nodes[activeTimerId]?.type === 'timer'
      ? (nodes[activeTimerId] as TimerNode)
      : null;

  const activeReminder =
    activeReminderId && nodes[activeReminderId]?.type === 'reminder'
      ? (nodes[activeReminderId] as ReminderNode)
      : null;

  const activeCounter =
    activeCounterId && nodes[activeCounterId]?.type === 'counter'
      ? (nodes[activeCounterId] as CounterNode)
      : null;

  const islandItems = useMemo(
    () =>
      Object.values(nodes).filter(
        (
          n
        ): n is
          | PomodoroNode
          | ActivityNode
          | TimerNode
          | ReminderNode
          | CounterNode =>
          (n.type === 'pomodoro' ||
            n.type === 'activity' ||
            n.type === 'timer' ||
            n.type === 'reminder' ||
            n.type === 'counter') &&
          (Boolean(n.pinnedToIsland) ||
            ((n.type === 'timer' || n.type === 'reminder') &&
              Boolean(n.isAlarming)) ||
            (n.type === 'counter' && Boolean(n.reminderAlarming)))
      ),
    [nodes]
  );

  const enabledReminderIdsKey = useMemo(
    () =>
      Object.values(nodes)
        .filter(
          (n): n is ReminderNode | CounterNode =>
            (n.type === 'reminder' && n.enabled && !n.isAlarming) ||
            (n.type === 'counter' &&
              Boolean(n.reminderEnabled) &&
              !n.reminderAlarming)
        )
        .map((n) => n.id)
        .join(','),
    [nodes]
  );

  const runningTimerIdsKey = useMemo(
    () =>
      Object.values(nodes)
        .filter((n): n is TimerNode => n.type === 'timer' && n.status === 'running')
        .map((n) => n.id)
        .join(','),
    [nodes]
  );

  const timerNotifiedIdsRef = useRef<Set<string>>(new Set());

  const isTauriEnv =
    typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  const focusTracker = useFocusTrackerState();
  const currentForegroundApp = focusTracker.current;

  // Tick ephemeral quick timer completion in main window
  useEffect(() => {
    if (quickTimer?.status !== 'running' || !quickTimer.runStartedAt) return;
    const id = window.setInterval(() => {
      setQuickTimer((prev) => {
        if (!prev || prev.status !== 'running' || !prev.runStartedAt) {
          return prev;
        }
        const elapsed =
          prev.accumulatedMs + Math.max(0, Date.now() - prev.runStartedAt);
        if (elapsed >= prev.targetMs) {
          const cfg = getPomodoroSoundSettings();
          if (cfg.enabled && cfg.volume > 0) {
            playPomodoroSound(cfg);
          }
          return {
            ...prev,
            accumulatedMs: prev.targetMs,
            runStartedAt: undefined,
            status: 'alarming',
          };
        }
        return prev;
      });
    }, 500);
    return () => window.clearInterval(id);
  }, [quickTimer?.status, quickTimer?.runStartedAt, quickTimer?.targetMs]);

  useEffect(() => {
    if (!isTauriEnv) return;
    void initGlobalAppUsage();
    const onFlush = () => {
      void flushGlobalAppUsage();
    };
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushGlobalAppUsage();
      }
    };
    window.addEventListener('beforeunload', onFlush);
    window.addEventListener('pagehide', onFlush);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.removeEventListener('beforeunload', onFlush);
      window.removeEventListener('pagehide', onFlush);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [isTauriEnv]);

  useEffect(() => {
    if (!appLimitAlert || appLimitAlert.dismissible !== false || isLocked) {
      return;
    }
    playPomodoroSound();
    const id = window.setInterval(() => {
      playPomodoroSound();
    }, 3500);
    return () => window.clearInterval(id);
  }, [appLimitAlert, isLocked]);

  useEffect(() => {
    if (
      !appLimitAlert ||
      appLimitAlert.dismissible !== false ||
      !currentForegroundApp?.processName
    ) {
      return;
    }
    const fg = currentForegroundApp.processName.toLowerCase();
    if (fg === 'app.exe' || fg === 'personal space.exe') {
      return;
    }
    const stillMatches = matchesAppLimitRule(currentForegroundApp, {
      id: appLimitAlert.ruleId,
      processName: appLimitAlert.processName,
      keyword: appLimitAlert.keyword,
      keywords: appLimitAlert.keywords,
    });
    if (!stillMatches) {
      queueMicrotask(() => setAppLimitAlert(null));
    }
  }, [appLimitAlert, currentForegroundApp]);

  useEffect(() => {
    if (!isTauriEnv || isLocked || !currentForegroundApp?.processName) return;
    let lastTick = Date.now();
    let cancelled = false;
    const fgApp = currentForegroundApp;

    const id = window.setInterval(async () => {
      const now = Date.now();
      const delta = Math.min(Math.max(0, now - lastTick), 5000);
      lastTick = now;
      if (delta === 0) return;

      const idleMs = await getSystemIdleMs();
      if (cancelled) return;
      const exceeded =
        idleMs < 60_000
          ? recordGlobalAppTick(fgApp, delta, now)
          : checkAppLimitStatus(fgApp, now);
      if (exceeded) {
        if (exceeded.dismissible) {
          playPomodoroSound();
        }
        const label = formatAppLimitLabel(exceeded.rule);
        setAppLimitAlert((prev) => {
          if (
            prev &&
            prev.ruleId === exceeded.rule.id &&
            prev.dismissible === exceeded.dismissible
          ) {
            return prev;
          }
          return {
            ruleId: exceeded.rule.id,
            processName: exceeded.rule.processName,
            keyword: exceeded.rule.keyword,
            keywords: exceeded.rule.keywords,
            label,
            limitMinutes: exceeded.rule.dailyLimitMinutes,
            usedMs: exceeded.usedMs,
            dismissible: exceeded.dismissible,
          };
        });
      }
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [isTauriEnv, isLocked, currentForegroundApp]);

  useEffect(() => {
    if (!isTauriEnv || isLocked || !currentForegroundApp) return;
    const now = Date.now();
    const updates: Record<string, PomodoroNode> = {};

    for (const node of Object.values(nodes)) {
      const hasRules =
        (node.type === 'pomodoro' &&
          ((node.trackedApps?.length ?? 0) > 0 ||
            (node.trackedRules?.length ?? 0) > 0)) ||
        false;
      if (
        node.type !== 'pomodoro' ||
        node.mode !== 'focus' ||
        !node.trackActiveApps ||
        !hasRules
      ) {
        continue;
      }

      const matched = isFocusMatched(
        currentForegroundApp,
        node.trackedApps,
        node.trackedRules
      );
      if (node.status === 'running' && !matched) {
        updates[node.id] = {
          ...node,
          ...createPausePatch(node, now, true),
          updatedAt: now,
        };
      } else if (node.status === 'paused' && node.waitingForFocus && matched) {
        updates[node.id] = {
          ...node,
          ...createStartPatch(now),
          updatedAt: now,
        };
      }
    }

    if (Object.keys(updates).length > 0) {
      queueMicrotask(() => {
        setNodes((prev) => ({ ...prev, ...updates }));
      });
    }
  }, [currentForegroundApp, isLocked, isTauriEnv, nodes]);

  const anyLiveTrackerRunning = useMemo(() => {
    if (!isTauriEnv || isLocked || !currentForegroundApp) return false;
    return Object.values(nodes).some(
      (n) =>
        (n.type === 'activity' &&
          n.trackingEnabled &&
          (n.trackedApps.length > 0 || n.trackedRules.length > 0) &&
          isFocusMatched(currentForegroundApp, n.trackedApps, n.trackedRules)) ||
        (n.type === 'pomodoro' && n.mode === 'focus' && n.status === 'running')
    );
  }, [currentForegroundApp, isLocked, isTauriEnv, nodes]);

  useEffect(() => {
    if (!anyLiveTrackerRunning || !currentForegroundApp) return;
    let lastTs = Date.now();
    const sourceLabel = getTrackedSourceLabel(currentForegroundApp);
    const flush = () => {
      const now = Date.now();
      const delta = Math.min(3000, Math.max(0, now - lastTs));
      lastTs = now;
      if (delta < 50) return;
      const dayKey = toLocalDateKey(now);
      setNodes((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const node of Object.values(prev)) {
          if (
            node.type === 'activity' &&
            node.trackingEnabled &&
            (node.trackedApps.length > 0 || node.trackedRules.length > 0) &&
            isFocusMatched(
              currentForegroundApp,
              node.trackedApps,
              node.trackedRules
            )
          ) {
            changed = true;
            const prevDayMap = node.dailyBreakdown?.[dayKey] ?? {};
            next[node.id] = {
              ...node,
              totalMs: node.totalMs + delta,
              dailyMs: {
                ...node.dailyMs,
                [dayKey]: (node.dailyMs[dayKey] ?? 0) + delta,
              },
              dailyBreakdown: {
                ...node.dailyBreakdown,
                [dayKey]: {
                  ...prevDayMap,
                  [sourceLabel]: (prevDayMap[sourceLabel] ?? 0) + delta,
                },
              },
              updatedAt: now,
            };
          } else if (
            node.type === 'pomodoro' &&
            node.mode === 'focus' &&
            node.status === 'running'
          ) {
            changed = true;
            const prevDayMap = node.dailyBreakdown?.[dayKey] ?? {};
            next[node.id] = {
              ...node,
              dailyBreakdown: {
                ...node.dailyBreakdown,
                [dayKey]: {
                  ...prevDayMap,
                  [sourceLabel]: (prevDayMap[sourceLabel] ?? 0) + delta,
                },
              },
            };
          }
        }
        return changed ? next : prev;
      });
    };

    const id = window.setInterval(flush, 1000);
    return () => {
      window.clearInterval(id);
      flush();
    };
  }, [anyLiveTrackerRunning, currentForegroundApp]);

  useEffect(() => {
    if (!isTauriEnv) return;

    const pathLabels: Record<string, string> = {};
    for (const item of islandItems) {
      if (item.parentId) {
        const parts: string[] = [];
        let cursor: string | null = item.parentId;
        const visited = new Set<string>();
        while (cursor && nodes[cursor] && !visited.has(cursor)) {
          visited.add(cursor);
          parts.unshift(nodes[cursor].title);
          cursor = nodes[cursor].parentId;
        }
        if (parts.length > 0) pathLabels[item.parentId] = parts.join(' › ');
      }
    }

    const shouldShow =
      !isLocked &&
      (islandItems.length > 0 || Boolean(appLimitAlert) || Boolean(quickTimer));
    const payload: IslandSyncPayload = {
      items: shouldShow ? islandItems : [],
      pathLabels,
      appLimitAlert: shouldShow ? appLimitAlert : null,
      quickTimer: shouldShow ? quickTimer : null,
    };

    emit<IslandSyncPayload>('island-sync', payload).catch(() => {});

    WebviewWindow.getByLabel('island')
      .then((win) => {
        if (!win) return;
        if (shouldShow) {
          win.show().catch(() => {});
        } else {
          win.hide().catch(() => {});
        }
      })
      .catch(() => {});
  }, [isLocked, islandItems, appLimitAlert, quickTimer, isTauriEnv, nodes]);

  useEffect(() => {
    if (!isTauriEnv) return;
    let disposed = false;
    let unlistenReady: (() => void) | undefined;
    let unlistenAction: (() => void) | undefined;
    let unlistenQuickCapture: (() => void) | undefined;

    listen('island-ready', () => {
      const currentNodes = latestStateRef.current.nodes;
      const locked = latestStateRef.current.isLocked;
      const items = Object.values(currentNodes).filter(
        (
          n
        ): n is
          | PomodoroNode
          | ActivityNode
          | TimerNode
          | ReminderNode
          | CounterNode =>
          (n.type === 'pomodoro' ||
            n.type === 'activity' ||
            n.type === 'timer' ||
            n.type === 'reminder' ||
            n.type === 'counter') &&
          (Boolean(n.pinnedToIsland) ||
            ((n.type === 'timer' || n.type === 'reminder') &&
              Boolean(n.isAlarming)) ||
            (n.type === 'counter' && Boolean(n.reminderAlarming)))
      );
      const pathLabels: Record<string, string> = {};
      for (const item of items) {
        if (item.parentId) {
          const parts: string[] = [];
          let cursor: string | null = item.parentId;
          const visited = new Set<string>();
          while (cursor && currentNodes[cursor] && !visited.has(cursor)) {
            visited.add(cursor);
            parts.unshift(currentNodes[cursor].title);
            cursor = currentNodes[cursor].parentId;
          }
          if (parts.length > 0) pathLabels[item.parentId] = parts.join(' › ');
        }
      }
      emit<IslandSyncPayload>('island-sync', {
        items: !locked ? items : [],
        pathLabels,
        quickTimer: !locked ? latestQuickTimerRef.current : null,
      }).catch(() => {});
    }).then((fn) => {
      if (disposed) fn();
      else unlistenReady = fn;
    });

    listen<IslandActionPayload>('island-action', (event) => {
      const action = event.payload;
      if (action.type === 'update') {
        setNodes((prev) => {
          const existing = prev[action.id];
          if (
            !existing ||
            (existing.type !== 'pomodoro' &&
              existing.type !== 'activity' &&
              existing.type !== 'timer' &&
              existing.type !== 'reminder' &&
              existing.type !== 'counter')
          ) {
            return prev;
          }
          if (
            existing.type === 'timer' &&
            'isAlarming' in action.patch &&
            action.patch.isAlarming
          ) {
            if (existing.status !== 'running') {
              return prev;
            }
            playTimerSound(existing);
          }
          return {
            ...prev,
            [action.id]: {
              ...existing,
              ...action.patch,
              updatedAt: Date.now(),
            } as SpaceNode,
          };
        });
      } else if (action.type === 'unpin') {
        setNodes((prev) => {
          const target = prev[action.id];
          if (!target) return prev;
          const isTempAlarm =
            ((target.type === 'timer' || target.type === 'reminder') &&
              Boolean(target.isAlarming)) ||
            (target.type === 'counter' && Boolean(target.reminderAlarming));
          if (!target.pinnedToIsland && !isTempAlarm) return prev;
          return {
            ...prev,
            [action.id]: {
              ...target,
              pinnedToIsland: false,
              ...(target.type === 'timer' || target.type === 'reminder'
                ? { isAlarming: false }
                : {}),
              ...(target.type === 'counter' ? { reminderAlarming: false } : {}),
              updatedAt: Date.now(),
            },
          };
        });
      } else if (action.type === 'dismiss-limit-alert') {
        const cur = latestLimitAlertRef.current;
        if (cur) {
          acknowledgeAppLimit(cur.ruleId);
        }
        setAppLimitAlert(null);
      } else if (action.type === 'quick-timer') {
        setQuickTimer(action.quickTimer);
      } else if (action.type === 'open') {
        const target = latestStateRef.current.nodes[action.id];
        if (target?.type === 'activity') {
          setActiveActivityId(action.id);
        } else if (target?.type === 'timer') {
          setActiveTimerId(action.id);
        } else if (target?.type === 'reminder') {
          setActiveReminderId(action.id);
        } else if (target?.type === 'counter') {
          setActiveCounterId(action.id);
        } else {
          setActivePomodoroId(action.id);
        }
        const mainWin = getCurrentWindow();
        mainWin.unminimize().catch(() => {});
        mainWin.show().catch(() => {});
        mainWin.setFocus().catch(() => {});
      }
    }).then((fn) => {
      if (disposed) fn();
      else unlistenAction = fn;
    });

    listen<QuickCaptureSubmitPayload>('quick-capture-submit', (event) => {
      const rawText = event.payload?.text?.trim();
      if (!rawText) return;
      const now = Date.now();
      const id = createId('note');
      const lines = rawText.split(/\r?\n/);
      const firstLine = lines[0].trim();
      const title =
        firstLine.length > 0
          ? firstLine.length <= 44
            ? firstLine
            : `${firstLine.slice(0, 41)}...`
          : 'Быстрая заметка';
      const content = lines.length > 1 ? lines.slice(1).join('\n').trim() || rawText : rawText;

      setNodes((prev) => {
        const minOrder = Object.values(prev).reduce(
          (min, n) =>
            n.parentId === null && n.type !== 'tile'
              ? Math.min(min, n.order ?? 0)
              : min,
          0
        );
        const quickNote: NoteNode = {
          id,
          parentId: null,
          type: 'note',
          title,
          content,
          icon: '⚡',
          isQuickNote: true,
          order: minOrder - 1,
          createdAt: now,
          updatedAt: now,
        };
        return { ...prev, [id]: quickNote };
      });
    }).then((fn) => {
      if (disposed) fn();
      else unlistenQuickCapture = fn;
    });

    return () => {
      disposed = true;
      unlistenReady?.();
      unlistenAction?.();
      unlistenQuickCapture?.();
    };
  }, [isTauriEnv]);

  const isEditingItem = Boolean(
    activeNote || activeChart || activeAlbum || activeBoard
  );

  const handleOpenTile = (id: string) => {
    setSearchQuery('');
    setActiveNoteId(null);
    setActiveChartId(null);
    setActiveAlbumId(null);
    setActiveBoardId(null);
    setCurrentTileId(id);
  };

  const handleNavigateBack = () => {
    if (activeNoteId) {
      setActiveNoteId(null);
      return;
    }
    if (activeChartId) {
      setActiveChartId(null);
      return;
    }
    if (activeAlbumId) {
      setActiveAlbumId(null);
      return;
    }
    if (activeBoardId) {
      setActiveBoardId(null);
      return;
    }
    if (currentTileId && nodes[currentTileId]) {
      setCurrentTileId(nodes[currentTileId].parentId);
    }
  };

  const handleTogglePin = (id: string) => {
    setNodes((prev) => {
      const target = prev[id];
      if (!target) return prev;
      return {
        ...prev,
        [id]: {
          ...target,
          pinned: !target.pinned,
        },
      };
    });
  };

  const handleTogglePinToIsland = (id: string) => {
    setNodes((prev) => {
      const target = prev[id];
      if (!target) return prev;
      return {
        ...prev,
        [id]: {
          ...target,
          pinnedToIsland: !target.pinnedToIsland,
          updatedAt: Date.now(),
        },
      };
    });
  };

  const handleUnpinFromIsland = (id: string) => {
    setNodes((prev) => {
      const target = prev[id];
      if (!target) return prev;
      return {
        ...prev,
        [id]: {
          ...target,
          pinnedToIsland: false,
          ...(target.type === 'timer' || target.type === 'reminder'
            ? { isAlarming: false }
            : {}),
          ...(target.type === 'counter' ? { reminderAlarming: false } : {}),
          updatedAt: Date.now(),
        },
      };
    });
  };

  const handleTogglePinToHome = (id: string) => {
    setNodes((prev) => {
      const target = prev[id];
      if (!target) return prev;
      const nextPinned = !target.pinnedToHome;
      const maxHomeOrder = Object.values(prev).reduce(
        (max, n) => (n.pinnedToHome ? Math.max(max, n.homeOrder ?? 0) : max),
        -1
      );
      return {
        ...prev,
        [id]: {
          ...target,
          pinnedToHome: nextPinned,
          homeOrder: nextPinned ? maxHomeOrder + 1 : target.homeOrder,
        },
      };
    });
  };

  const handleDndStart = (event: DragStartEvent, scope: DragScope) => {
    const id = String(event.active.id);
    const node = nodes[id];
    if (node) {
      setActiveDragNode({ scope, node });
    }
  };

  const handleDndEnd = (event: DragEndEvent, scope: DragScope) => {
    setActiveDragNode(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const sourceId = String(active.id);
    const targetId = String(over.id);

    if (scope === 'home') {
      const fromIdx = pinnedHomeItems.findIndex((n) => n.id === sourceId);
      const toIdx = pinnedHomeItems.findIndex((n) => n.id === targetId);
      if (fromIdx === -1 || toIdx === -1) return;
      const reordered = arrayMove(pinnedHomeItems, fromIdx, toIdx);
      setNodes((prev) => {
        const next = { ...prev };
        reordered.forEach((item, index) => {
          if (next[item.id]) {
            next[item.id] = { ...next[item.id], homeOrder: index };
          }
        });
        return next;
      });
      return;
    }

    const list: SpaceNode[] =
      scope === 'tile' ? [...visibleTiles] : [...visibleItems];
    const fromIdx = list.findIndex((n) => n.id === sourceId);
    const toIdx = list.findIndex((n) => n.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const targetPinned = Boolean(list[toIdx].pinned);
    const reordered = arrayMove(list, fromIdx, toIdx);
    setNodes((prev) => {
      const next = { ...prev };
      reordered.forEach((item, index) => {
        if (next[item.id]) {
          next[item.id] = {
            ...next[item.id],
            order: index,
            pinned: item.id === sourceId ? targetPinned : next[item.id].pinned,
          };
        }
      });
      return next;
    });
  };

  const handleSaveTile = (data: {
    title: string;
    coverImage?: string;
    accentColor?: string;
  }) => {
    const now = Date.now();
    if (tileModalState.editingTile) {
      const targetId = tileModalState.editingTile.id;
      setNodes((prev) => {
        const existing = prev[targetId];
        if (!existing || existing.type !== 'tile') return prev;
        return {
          ...prev,
          [targetId]: {
            ...existing,
            title: data.title,
            coverImage: data.coverImage,
            accentColor: data.accentColor,
            updatedAt: now,
          },
        };
      });
    } else {
      const id = createId('tile');
      const maxOrder = visibleTiles.reduce(
        (max, t) => Math.max(max, t.order ?? 0),
        -1
      );
      const newTile: TileNode = {
        id,
        parentId: currentTileId,
        type: 'tile',
        title: data.title,
        order: maxOrder + 1,
        coverImage: data.coverImage,
        accentColor: data.accentColor,
        createdAt: now,
        updatedAt: now,
      };
      setNodes((prev) => ({ ...prev, [id]: newTile }));
    }
    setTileModalState({ open: false, editingTile: null });
  };

  const handleConfirmDeleteNode = () => {
    const id = confirmDeleteNodeId;
    if (!id) return;
    setNodes((prev) => {
      const toDelete = new Set<string>([id]);
      let added = true;
      while (added) {
        added = false;
        for (const node of Object.values(prev)) {
          if (node.parentId && toDelete.has(node.parentId) && !toDelete.has(node.id)) {
            toDelete.add(node.id);
            added = true;
          }
        }
      }
      const next = { ...prev };
      for (const delId of toDelete) {
        delete next[delId];
      }
      return next;
    });
    if (activeNoteId === id) setActiveNoteId(null);
    if (activeChartId === id) setActiveChartId(null);
    if (activeAlbumId === id) setActiveAlbumId(null);
    if (activeTrackerId === id) setActiveTrackerId(null);
    if (activeStreakId === id) setActiveStreakId(null);
    if (activeBoardId === id) setActiveBoardId(null);
    if (activePomodoroId === id) setActivePomodoroId(null);
    if (activeDeadlineId === id) setActiveDeadlineId(null);
    if (activeActivityId === id) setActiveActivityId(null);
    if (activeTimerId === id) setActiveTimerId(null);
    if (activeReminderId === id) setActiveReminderId(null);
    if (activeCounterId === id) setActiveCounterId(null);
    setConfirmDeleteNodeId(null);
  };

  const handleCreateNote = () => {
    const now = Date.now();
    const id = createId('note');
    const maxOrder = visibleItems.reduce(
      (max, n) => Math.max(max, n.order ?? 0),
      -1
    );
    const newNote: NoteNode = {
      id,
      parentId: currentTileId,
      type: 'note',
      title: 'Новая заметка',
      order: maxOrder + 1,
      content: '',
      createdAt: now,
      updatedAt: now,
    };
    setNodes((prev) => ({ ...prev, [id]: newNote }));
    setSearchQuery('');
    setActiveChartId(null);
    setActiveAlbumId(null);
    setActiveNoteId(id);
  };

  const handleCreateChart = (data: {
    title: string;
    unit: string;
    goal?: number;
    accentColor: string;
  }) => {
    const now = Date.now();
    const id = createId('chart');
    const maxOrder = visibleItems.reduce(
      (max, n) => Math.max(max, n.order ?? 0),
      -1
    );
    const newChart: ChartNode = {
      id,
      parentId: currentTileId,
      type: 'chart',
      title: data.title,
      order: maxOrder + 1,
      unit: data.unit,
      goal: data.goal,
      accentColor: data.accentColor,
      entries: [],
      createdAt: now,
      updatedAt: now,
    };
    setNodes((prev) => ({ ...prev, [id]: newChart }));
    setChartModalOpen(false);
    setSearchQuery('');
    setActiveNoteId(null);
    setActiveAlbumId(null);
    setActiveChartId(id);
  };

  const handleCreateAlbum = () => {
    const now = Date.now();
    const id = createId('album');
    const maxOrder = visibleItems.reduce(
      (max, n) => Math.max(max, n.order ?? 0),
      -1
    );
    const newAlbum: AlbumNode = {
      id,
      parentId: currentTileId,
      type: 'album',
      title: 'Новый альбом',
      order: maxOrder + 1,
      photos: [],
      createdAt: now,
      updatedAt: now,
    };
    setNodes((prev) => ({ ...prev, [id]: newAlbum }));
    setSearchQuery('');
    setActiveNoteId(null);
    setActiveChartId(null);
    setActiveAlbumId(id);
  };

  const handleCreateTracker = (data: {
    title: string;
    icon?: string;
    accentColor: string;
    initialTimestamp?: number;
  }) => {
    const now = Date.now();
    const id = createId('tracker');
    const maxOrder = visibleItems.reduce(
      (max, n) => Math.max(max, n.order ?? 0),
      -1
    );
    const newTracker: TrackerNode = {
      id,
      parentId: currentTileId,
      type: 'tracker',
      title: data.title,
      icon: data.icon,
      accentColor: data.accentColor,
      order: maxOrder + 1,
      entries: data.initialTimestamp
        ? [{ id: createId('tr'), timestamp: data.initialTimestamp }]
        : [],
      createdAt: now,
      updatedAt: now,
    };
    setNodes((prev) => ({ ...prev, [id]: newTracker }));
    setTrackerModalOpen(false);
    setSearchQuery('');
  };

  const handleCreateStreak = (data: {
    title: string;
    icon?: string;
    accentColor: string;
    startedAt: number;
    goalDays?: number;
    thresholdMode: StreakThresholdMode;
    showOnHomeWhenExceeded: boolean;
  }) => {
    const now = Date.now();
    const id = createId('streak');
    const maxOrder = visibleItems.reduce(
      (max, n) => Math.max(max, n.order ?? 0),
      -1
    );
    const newStreak: StreakNode = {
      id,
      parentId: currentTileId,
      type: 'streak',
      title: data.title,
      icon: data.icon,
      accentColor: data.accentColor,
      startedAt: data.startedAt,
      goalDays: data.goalDays,
      thresholdMode: data.thresholdMode,
      showOnHomeWhenExceeded: data.showOnHomeWhenExceeded,
      order: maxOrder + 1,
      history: [],
      createdAt: now,
      updatedAt: now,
    };
    setNodes((prev) => ({ ...prev, [id]: newStreak }));
    setStreakModalOpen(false);
    setSearchQuery('');
  };

  const handleCreateBoard = () => {
    const now = Date.now();
    const id = createId('board');
    const maxOrder = visibleItems.reduce(
      (max, n) => Math.max(max, n.order ?? 0),
      -1
    );
    const newBoard: BoardNode = {
      id,
      parentId: currentTileId,
      type: 'board',
      title: 'Новая доска',
      icon: '📋',
      order: maxOrder + 1,
      columns: [
        { id: createId('col'), title: 'К выполнению', color: '#94a3b8' },
        { id: createId('col'), title: 'В работе', color: '#60a5fa' },
        { id: createId('col'), title: 'Готово', color: '#34d399' },
      ],
      cards: [],
      createdAt: now,
      updatedAt: now,
    };
    setNodes((prev) => ({ ...prev, [id]: newBoard }));
    setSearchQuery('');
    setActiveNoteId(null);
    setActiveChartId(null);
    setActiveAlbumId(null);
    setActiveBoardId(id);
  };

  const handleCreatePomodoro = (data: {
    title: string;
    icon?: string;
    accentColor: string;
    focusMinutes: number;
    breakMinutes: number;
  }) => {
    const now = Date.now();
    const id = createId('pomo');
    const maxOrder = visibleItems.reduce(
      (max, n) => Math.max(max, n.order ?? 0),
      -1
    );
    const newPomo: PomodoroNode = {
      id,
      parentId: currentTileId,
      type: 'pomodoro',
      title: data.title,
      icon: data.icon,
      accentColor: data.accentColor,
      focusMinutes: data.focusMinutes,
      breakMinutes: data.breakMinutes,
      mode: 'focus',
      status: 'idle',
      accumulatedMs: 0,
      totalFocusMs: 0,
      history: [],
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    setNodes((prev) => ({ ...prev, [id]: newPomo }));
    setPomodoroModalOpen(false);
    setSearchQuery('');
  };

  const handleCreateDeadline = (data: {
    title: string;
    icon?: string;
    accentColor: string;
    dueAt: number;
    repeat: DeadlineRepeat;
    customDays?: number;
    showOnHomeWhenDue: boolean;
  }) => {
    const now = Date.now();
    const id = createId('deadline');
    const maxOrder = visibleItems.reduce(
      (max, n) => Math.max(max, n.order ?? 0),
      -1
    );
    const newDeadline: DeadlineNode = {
      id,
      parentId: currentTileId,
      type: 'deadline',
      title: data.title,
      icon: data.icon,
      accentColor: data.accentColor,
      dueAt: data.dueAt,
      repeat: data.repeat,
      customDays: data.customDays,
      showOnHomeWhenDue: data.showOnHomeWhenDue,
      history: [],
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    setNodes((prev) => ({ ...prev, [id]: newDeadline }));
    setDeadlineModalOpen(false);
    setSearchQuery('');
  };

  const handleCreateActivity = (data: {
    title: string;
    icon?: string;
    accentColor: string;
  }) => {
    const now = Date.now();
    const id = createId('activity');
    const maxOrder = visibleItems.reduce(
      (max, n) => Math.max(max, n.order ?? 0),
      -1
    );
    const newActivity: ActivityNode = {
      id,
      parentId: currentTileId,
      type: 'activity',
      title: data.title,
      icon: data.icon,
      accentColor: data.accentColor,
      trackingEnabled: true,
      trackedApps: [],
      trackedRules: [],
      totalMs: 0,
      dailyMs: {},
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    setNodes((prev) => ({ ...prev, [id]: newActivity }));
    setActivityModalOpen(false);
    setActiveActivityId(id);
    setSearchQuery('');
  };

  const handleCreateTimer = (data: {
    title: string;
    icon?: string;
    accentColor: string;
    mode: TimerMode;
    targetMs: number;
    soundEnabled: boolean;
    soundId: TimerSoundId;
    soundVolume: number;
  }) => {
    const now = Date.now();
    const id = createId('timer');
    const maxOrder = visibleItems.reduce(
      (max, n) => Math.max(max, n.order ?? 0),
      -1
    );
    const newTimer: TimerNode = {
      id,
      parentId: currentTileId,
      type: 'timer',
      title: data.title,
      icon: data.icon,
      accentColor: data.accentColor,
      mode: data.mode,
      targetMs: data.targetMs,
      status: 'idle',
      accumulatedMs: 0,
      soundEnabled: data.soundEnabled,
      soundId: data.soundId,
      soundVolume: data.soundVolume,
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    setNodes((prev) => ({ ...prev, [id]: newTimer }));
    setTimerModalOpen(false);
    setSearchQuery('');
  };

  const handleCreateReminder = (data: {
    title: string;
    icon?: string;
    accentColor: string;
    intervalMinutes: number;
    idleThresholdSeconds: number;
    requireActivity: boolean;
    soundEnabled: boolean;
    soundId: TimerSoundId;
    soundVolume: number;
  }) => {
    const now = Date.now();
    const id = createId('reminder');
    const maxOrder = visibleItems.reduce(
      (max, n) => Math.max(max, n.order ?? 0),
      -1
    );
    const newReminder: ReminderNode = {
      id,
      parentId: currentTileId,
      type: 'reminder',
      title: data.title,
      icon: data.icon,
      accentColor: data.accentColor,
      intervalMinutes: data.intervalMinutes,
      idleThresholdSeconds: data.idleThresholdSeconds,
      requireActivity: data.requireActivity,
      enabled: true,
      accumulatedActiveMs: 0,
      completedCount: 0,
      soundEnabled: data.soundEnabled,
      soundId: data.soundId,
      soundVolume: data.soundVolume,
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    setNodes((prev) => ({ ...prev, [id]: newReminder }));
    setReminderModalOpen(false);
    setSearchQuery('');
  };

  const handleCreateCounter = (data: {
    title: string;
    icon?: string;
    accentColor: string;
    step: number;
    unit: string;
    dailyGoal?: number;
    reminderEnabled: boolean;
    reminderIntervalMinutes: number;
    reminderIdleThresholdSeconds: number;
    reminderRequireActivity: boolean;
    soundEnabled: boolean;
    soundId: TimerSoundId;
    soundVolume: number;
  }) => {
    const now = Date.now();
    const id = createId('counter');
    const maxOrder = visibleItems.reduce(
      (max, n) => Math.max(max, n.order ?? 0),
      -1
    );
    const newCounter: CounterNode = {
      id,
      parentId: currentTileId,
      type: 'counter',
      title: data.title,
      icon: data.icon,
      accentColor: data.accentColor,
      step: data.step,
      unit: data.unit,
      dailyGoal: data.dailyGoal,
      dailyCounts: {},
      reminderEnabled: data.reminderEnabled,
      reminderIntervalMinutes: data.reminderIntervalMinutes,
      reminderIdleThresholdSeconds: data.reminderIdleThresholdSeconds,
      reminderRequireActivity: data.reminderRequireActivity,
      reminderAccumulatedMs: 0,
      soundEnabled: data.soundEnabled,
      soundId: data.soundId,
      soundVolume: data.soundVolume,
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    setNodes((prev) => ({ ...prev, [id]: newCounter }));
    setCounterModalOpen(false);
    setSearchQuery('');
  };

  const handleUpdateNote = (
    id: string,
    patch: Partial<
      Pick<NoteNode, 'title' | 'content' | 'icon' | 'blocks' | 'coverImage' | 'images'>
    >
  ) => {
    setNodes((prev) => {
      const existing = prev[id];
      if (!existing || existing.type !== 'note') return prev;
      return {
        ...prev,
        [id]: {
          ...existing,
          ...patch,
          updatedAt: Date.now(),
        },
      };
    });
  };

  const handleUpdateTracker = (
    id: string,
    patch: Partial<
      Pick<TrackerNode, 'title' | 'icon' | 'accentColor' | 'coverImage' | 'entries'>
    >
  ) => {
    setNodes((prev) => {
      const existing = prev[id];
      if (!existing || existing.type !== 'tracker') return prev;
      return {
        ...prev,
        [id]: {
          ...existing,
          ...patch,
          updatedAt: Date.now(),
        },
      };
    });
  };

  const handleUpdateStreak = (
    id: string,
    patch: Partial<
      Pick<
        StreakNode,
        | 'title'
        | 'startedAt'
        | 'goalDays'
        | 'thresholdMode'
        | 'showOnHomeWhenExceeded'
        | 'icon'
        | 'accentColor'
        | 'coverImage'
        | 'history'
      >
    >
  ) => {
    setNodes((prev) => {
      const existing = prev[id];
      if (!existing || existing.type !== 'streak') return prev;
      return {
        ...prev,
        [id]: {
          ...existing,
          ...patch,
          updatedAt: Date.now(),
        },
      };
    });
  };

  const handleUpdateBoard = (
    id: string,
    patch: Partial<
      Pick<BoardNode, 'title' | 'icon' | 'coverImage' | 'columns' | 'cards'>
    >
  ) => {
    setNodes((prev) => {
      const existing = prev[id];
      if (!existing || existing.type !== 'board') return prev;
      return {
        ...prev,
        [id]: {
          ...existing,
          ...patch,
          updatedAt: Date.now(),
        },
      };
    });
  };

  const handleUpdatePomodoro = (
    id: string,
    patch: Partial<
      Pick<
        PomodoroNode,
        | 'title'
        | 'icon'
        | 'accentColor'
        | 'coverImage'
        | 'focusMinutes'
        | 'breakMinutes'
        | 'mode'
        | 'status'
        | 'accumulatedMs'
        | 'runStartedAt'
        | 'totalFocusMs'
        | 'history'
        | 'trackActiveApps'
        | 'trackedApps'
        | 'trackedRules'
        | 'waitingForFocus'
        | 'dailyBreakdown'
      >
    >
  ) => {
    setNodes((prev) => {
      const existing = prev[id];
      if (!existing || existing.type !== 'pomodoro') return prev;
      return {
        ...prev,
        [id]: {
          ...existing,
          ...patch,
          updatedAt: Date.now(),
        },
      };
    });
  };

  const handleUpdateDeadline = (
    id: string,
    patch: Partial<
      Pick<
        DeadlineNode,
        | 'title'
        | 'icon'
        | 'accentColor'
        | 'coverImage'
        | 'dueAt'
        | 'repeat'
        | 'customDays'
        | 'completedAt'
        | 'showOnHomeWhenDue'
        | 'history'
      >
    >
  ) => {
    setNodes((prev) => {
      const existing = prev[id];
      if (!existing || existing.type !== 'deadline') return prev;
      return {
        ...prev,
        [id]: {
          ...existing,
          ...patch,
          updatedAt: Date.now(),
        },
      };
    });
  };

  const handleUpdateActivity = (id: string, patch: ActivityPatch) => {
    setNodes((prev) => {
      const existing = prev[id];
      if (!existing || existing.type !== 'activity') return prev;
      return {
        ...prev,
        [id]: {
          ...existing,
          ...patch,
          updatedAt: Date.now(),
        },
      };
    });
  };

  const handleUpdateTimer = (id: string, patch: TimerPatch) => {
    setNodes((prev) => {
      const existing = prev[id];
      if (!existing || existing.type !== 'timer') return prev;
      if ('isAlarming' in patch && patch.isAlarming) {
        if (existing.status !== 'running') {
          return prev;
        }
        playTimerSound(existing);
      }
      return {
        ...prev,
        [id]: {
          ...existing,
          ...patch,
          updatedAt: Date.now(),
        },
      };
    });
  };

  useEffect(() => {
    if (!runningTimerIdsKey) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      const currentNodes = latestStateRef.current.nodes;
      for (const node of Object.values(currentNodes)) {
        if (node.type === 'timer' && node.status === 'running') {
          checkTimerTickCompletion(
            node,
            now,
            timerNotifiedIdsRef.current,
            (timerId, patch) => handleUpdateTimer(timerId, patch)
          );
        }
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [runningTimerIdsKey]);

  const handleUpdateReminder = (id: string, patch: ReminderPatch) => {
    setNodes((prev) => {
      const existing = prev[id];
      if (!existing || existing.type !== 'reminder') return prev;
      return {
        ...prev,
        [id]: {
          ...existing,
          ...patch,
          updatedAt: Date.now(),
        },
      };
    });
  };

  const handleUpdateCounter = (id: string, patch: CounterPatch) => {
    setNodes((prev) => {
      const existing = prev[id];
      if (!existing || existing.type !== 'counter') return prev;
      return {
        ...prev,
        [id]: {
          ...existing,
          ...patch,
          updatedAt: Date.now(),
        },
      };
    });
  };

  useEffect(() => {
    if (!enabledReminderIdsKey) return;
    let lastTick = Date.now();
    let cancelled = false;

    const id = window.setInterval(async () => {
      const now = Date.now();
      const rawDelta = Math.max(0, now - lastTick);
      lastTick = now;
      const delta = Math.min(rawDelta, 2500);
      if (delta === 0) return;

      const idleMs = await getSystemIdleMs();
      if (cancelled) return;

      const toRing: ReminderNode[] = [];
      const counterToRing: CounterNode[] = [];
      setNodes((prev) => {
        let changed = false;
        const next: Record<string, SpaceNode> = { ...prev };

        for (const node of Object.values(prev)) {
          if (node.type === 'reminder' && node.enabled && !node.isAlarming) {
            const thresholdMs =
              Math.max(10, node.idleThresholdSeconds || 60) * 1000;
            const isActiveNow = !node.requireActivity || idleMs < thresholdMs;

            if (!isActiveNow) {
              if (!node.isPausedByIdle) {
                changed = true;
                next[node.id] = { ...node, isPausedByIdle: true };
              }
              continue;
            }

            const intervalMs = Math.max(1, node.intervalMinutes || 45) * 60_000;
            const nextAcc = (node.accumulatedActiveMs || 0) + delta;

            if (nextAcc >= intervalMs) {
              changed = true;
              const updated: ReminderNode = {
                ...node,
                accumulatedActiveMs: intervalMs,
                isAlarming: true,
                isPausedByIdle: false,
                updatedAt: now,
              };
              next[node.id] = updated;
              toRing.push(updated);
            } else {
              changed = true;
              next[node.id] = {
                ...node,
                accumulatedActiveMs: nextAcc,
                isPausedByIdle: false,
              };
            }
          } else if (
            node.type === 'counter' &&
            node.reminderEnabled &&
            !node.reminderAlarming
          ) {
            const thresholdMs =
              Math.max(10, node.reminderIdleThresholdSeconds || 60) * 1000;
            const requireAct = node.reminderRequireActivity !== false;
            const isActiveNow = !requireAct || idleMs < thresholdMs;

            if (!isActiveNow) {
              if (!node.reminderPausedByIdle) {
                changed = true;
                next[node.id] = { ...node, reminderPausedByIdle: true };
              }
              continue;
            }

            const intervalMs =
              Math.max(1, node.reminderIntervalMinutes || 45) * 60_000;
            const nextAcc = (node.reminderAccumulatedMs || 0) + delta;

            if (nextAcc >= intervalMs) {
              changed = true;
              const updated: CounterNode = {
                ...node,
                reminderAccumulatedMs: intervalMs,
                reminderAlarming: true,
                reminderPausedByIdle: false,
                updatedAt: now,
              };
              next[node.id] = updated;
              counterToRing.push(updated);
            } else {
              changed = true;
              next[node.id] = {
                ...node,
                reminderAccumulatedMs: nextAcc,
                reminderPausedByIdle: false,
              };
            }
          }
        }

        return changed ? next : prev;
      });

      for (const rem of toRing) {
        playReminderSound(rem);
      }
      if (counterToRing.length > 0) {
        const fallback = getPomodoroSoundSettings();
        for (const cnt of counterToRing) {
          playPomodoroSound({
            enabled: cnt.soundEnabled ?? fallback.enabled,
            soundId: cnt.soundId ?? fallback.soundId,
            volume: cnt.soundVolume ?? fallback.volume,
          });
        }
      }
    }, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [enabledReminderIdsKey]);

  const handleUpdateChart = (
    id: string,
    patch: Partial<Pick<ChartNode, 'title' | 'unit' | 'goal' | 'entries'>>
  ) => {
    setNodes((prev) => {
      const existing = prev[id];
      if (!existing || existing.type !== 'chart') return prev;
      return {
        ...prev,
        [id]: {
          ...existing,
          ...patch,
          updatedAt: Date.now(),
        },
      };
    });
  };

  const handleUpdateAlbum = (
    id: string,
    patch: Partial<Pick<AlbumNode, 'title' | 'photos'>>
  ) => {
    setNodes((prev) => {
      const existing = prev[id];
      if (!existing || existing.type !== 'album') return prev;
      return {
        ...prev,
        [id]: {
          ...existing,
          ...patch,
          updatedAt: Date.now(),
        },
      };
    });
  };

  const handleCreateVault = async (masterKey: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const salt = generateSaltBase64();
      const key = await deriveAesKey(masterKey, salt);
      setActiveBlobKey(key);
      const vault = await encryptNodes(key, salt, INITIAL_NODES);
      await saveStoredVault(vault);
      setSessionCrypto({ key, salt });
      setNodes(INITIAL_NODES);
      setHasVault(true);
      setIsLocked(false);
    } catch {
      setAuthError('Не удалось создать зашифрованное хранилище');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUnlock = async (masterKey: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const vault = await loadStoredVault();
      if (!vault) {
        setHasVault(false);
        setAuthError('Хранилище не найдено');
        return;
      }
      const decrypted = await decryptVault(masterKey, vault);
      const { nodes: migratedNodes, migrated } = await migrateNodesToBlobs(
        decrypted.key,
        decrypted.nodes
      );
      if (migrated) {
        const cleanVault = await encryptNodes(
          decrypted.key,
          decrypted.salt,
          migratedNodes
        );
        await saveStoredVault(cleanVault);
      }
      setSessionCrypto({ key: decrypted.key, salt: decrypted.salt });
      setNodes(migratedNodes);
      setIsLocked(false);
      void pruneUnusedBlobs(migratedNodes);
    } catch {
      setAuthError('Неверный мастер-ключ');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRestoreBackupOnLock = async (
    vault: EncryptedVault,
    masterKey: string
  ) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const decrypted = await decryptVault(masterKey, vault);
      if (vault.blobs) {
        for (const [id, b64] of Object.entries(vault.blobs)) {
          await saveRawBlob(id, fromBase64(b64));
        }
      }
      const { nodes: migratedNodes, migrated } = await migrateNodesToBlobs(
        decrypted.key,
        decrypted.nodes
      );
      const vaultToSave = migrated
        ? await encryptNodes(decrypted.key, decrypted.salt, migratedNodes)
        : { ...vault, blobs: undefined };
      await saveStoredVault(vaultToSave);
      setSessionCrypto({ key: decrypted.key, salt: decrypted.salt });
      setNodes(migratedNodes);
      setHasVault(true);
      setIsLocked(false);
    } catch {
      setAuthError('Неверный мастер-ключ для этого бэкапа');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetVault = async () => {
    setActiveBlobKey(null);
    await clearStoredVault();
    await clearAllBlobs();
    setSessionCrypto(null);
    setNodes({});
    setHasVault(false);
    setCurrentTileId(null);
    setActiveNoteId(null);
    setActiveChartId(null);
    setActiveAlbumId(null);
    setActiveBoardId(null);
    setSearchQuery('');
  };

  const handleLock = async () => {
    await flushVaultSave();
    setActiveBlobKey(null);
    setIsLocked(true);
    setSessionCrypto(null);
    setNodes({});
    setActiveNoteId(null);
    setActiveChartId(null);
    setActiveAlbumId(null);
    setActiveBoardId(null);
    setAuthError(null);
  };

  const renderNodeCard = (item: SpaceNode, pathLabel?: string) => {
    if (item.type === 'tile') {
      const counts = childCounts[item.id] || {
        tiles: 0,
        notes: 0,
        charts: 0,
      };
      return (
        <TileCard
          tile={item}
          subTilesCount={counts.tiles}
          notesCount={counts.notes}
          chartsCount={counts.charts}
          runningTimer={activeTileTimers[item.id]}
          overdueDeadlines={overdueTileDeadlines[item.id]}
          pathLabel={pathLabel}
          onOpen={handleOpenTile}
          onEdit={(t) => setTileModalState({ open: true, editingTile: t })}
          onTogglePin={handleTogglePin}
          onTogglePinToHome={handleTogglePinToHome}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      );
    }
    if (item.type === 'chart') {
      return (
        <ChartCard
          chart={item}
          pathLabel={pathLabel}
          onOpen={(id) => setActiveChartId(id)}
          onTogglePin={handleTogglePin}
          onTogglePinToHome={handleTogglePinToHome}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      );
    }
    if (item.type === 'album') {
      return (
        <AlbumCard
          album={item}
          pathLabel={pathLabel}
          onOpen={(id) => setActiveAlbumId(id)}
          onTogglePin={handleTogglePin}
          onTogglePinToHome={handleTogglePinToHome}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      );
    }
    if (item.type === 'tracker') {
      return (
        <TrackerCard
          tracker={item}
          pathLabel={pathLabel}
          onOpen={(id) => setActiveTrackerId(id)}
          onEditCover={(t) => setNoteBgTarget(t)}
          onTogglePin={handleTogglePin}
          onTogglePinToHome={handleTogglePinToHome}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      );
    }
    if (item.type === 'streak') {
      return (
        <StreakCard
          streak={item}
          pathLabel={pathLabel}
          onOpen={(id) => setActiveStreakId(id)}
          onEditCover={(s) => setNoteBgTarget(s)}
          onTogglePin={handleTogglePin}
          onTogglePinToHome={handleTogglePinToHome}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      );
    }
    if (item.type === 'board') {
      return (
        <BoardCard
          board={item}
          pathLabel={pathLabel}
          onOpen={(id) => setActiveBoardId(id)}
          onEditCover={(b) => setNoteBgTarget(b)}
          onTogglePin={handleTogglePin}
          onTogglePinToHome={handleTogglePinToHome}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      );
    }
    if (item.type === 'pomodoro') {
      return (
        <PomodoroCard
          pomodoro={item}
          pathLabel={pathLabel}
          onOpen={(id) => setActivePomodoroId(id)}
          onUpdate={handleUpdatePomodoro}
          onEditCover={(p) => setNoteBgTarget(p)}
          onTogglePin={handleTogglePin}
          onTogglePinToHome={handleTogglePinToHome}
          onTogglePinToIsland={handleTogglePinToIsland}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      );
    }
    if (item.type === 'deadline') {
      return (
        <DeadlineCard
          deadline={item}
          pathLabel={pathLabel}
          onOpen={(id) => setActiveDeadlineId(id)}
          onUpdate={handleUpdateDeadline}
          onEditCover={(d) => setNoteBgTarget(d)}
          onTogglePin={handleTogglePin}
          onTogglePinToHome={handleTogglePinToHome}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      );
    }
    if (item.type === 'activity') {
      return (
        <ActivityCard
          activity={item}
          pathLabel={pathLabel}
          onOpen={(id) => setActiveActivityId(id)}
          onUpdate={handleUpdateActivity}
          onEditCover={(a) => setNoteBgTarget(a)}
          onTogglePin={handleTogglePin}
          onTogglePinToHome={handleTogglePinToHome}
          onTogglePinToIsland={handleTogglePinToIsland}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      );
    }
    if (item.type === 'timer') {
      return (
        <TimerCard
          timer={item}
          pathLabel={pathLabel}
          onOpen={(id) => setActiveTimerId(id)}
          onUpdate={handleUpdateTimer}
          onEditCover={(t) => setNoteBgTarget(t)}
          onTogglePin={handleTogglePin}
          onTogglePinToHome={handleTogglePinToHome}
          onTogglePinToIsland={handleTogglePinToIsland}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      );
    }
    if (item.type === 'reminder') {
      return (
        <ReminderCard
          reminder={item}
          pathLabel={pathLabel}
          onOpen={(id) => setActiveReminderId(id)}
          onUpdate={handleUpdateReminder}
          onEditCover={(r) => setNoteBgTarget(r)}
          onTogglePin={handleTogglePin}
          onTogglePinToHome={handleTogglePinToHome}
          onTogglePinToIsland={handleTogglePinToIsland}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      );
    }
    if (item.type === 'counter') {
      return (
        <CounterCard
          counter={item}
          pathLabel={pathLabel}
          onOpen={(id) => setActiveCounterId(id)}
          onUpdate={handleUpdateCounter}
          onEditCover={(c) => setNoteBgTarget(c)}
          onTogglePin={handleTogglePin}
          onTogglePinToHome={handleTogglePinToHome}
          onTogglePinToIsland={handleTogglePinToIsland}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      );
    }
    return (
      <NoteCard
        note={item}
        pathLabel={pathLabel}
        onOpen={(id) => setActiveNoteId(id)}
        onEditCover={(n) => setNoteBgTarget(n)}
        onTogglePin={handleTogglePin}
        onTogglePinToHome={handleTogglePinToHome}
        onDelete={(id) => setConfirmDeleteNodeId(id)}
      />
    );
  };

  if (!vaultChecked) {
    return <div className="lock-screen" />;
  }

  if (isLocked) {
    return (
      <LockScreen
        hasVault={hasVault}
        isBusy={authBusy}
        error={authError}
        onUnlock={handleUnlock}
        onCreateVault={handleCreateVault}
        onRestoreBackup={handleRestoreBackupOnLock}
        onResetVault={handleResetVault}
      />
    );
  }

  const currentTile = currentTileId ? nodes[currentTileId] : null;
  const activeItemTitle =
    activeNote?.title ||
    activeChart?.title ||
    activeAlbum?.title ||
    activeBoard?.title;
  const confirmTargetNode = confirmDeleteNodeId
    ? nodes[confirmDeleteNodeId]
    : null;

  return (
    <div className="app-shell">
      {!isTauriEnv && (
        <DynamicIsland
          items={islandItems}
          getPathLabel={getPathLabel}
          onUpdatePomodoro={handleUpdatePomodoro}
          onUpdateActivity={handleUpdateActivity}
          onUpdateTimer={handleUpdateTimer}
          onUpdateReminder={handleUpdateReminder}
          onUpdateCounter={handleUpdateCounter}
          appLimitAlert={appLimitAlert}
          onDismissAppLimitAlert={() => {
            const cur = latestLimitAlertRef.current;
            if (cur) {
              acknowledgeAppLimit(cur.ruleId);
            }
            setAppLimitAlert(null);
          }}
          quickTimer={quickTimer}
          onChangeQuickTimer={setQuickTimer}
          onOpenItem={(id) => {
            if (nodes[id]?.type === 'activity') {
              setActiveActivityId(id);
            } else if (nodes[id]?.type === 'timer') {
              setActiveTimerId(id);
            } else if (nodes[id]?.type === 'reminder') {
              setActiveReminderId(id);
            } else if (nodes[id]?.type === 'counter') {
              setActiveCounterId(id);
            } else {
              setActivePomodoroId(id);
            }
          }}
          onUnpinFromIsland={handleUnpinFromIsland}
        />
      )}
      <header className="topbar">
        <div className="topbar-left">
          {(currentTileId !== null || isEditingItem) && (
            <button
              type="button"
              className="icon-btn"
              onClick={handleNavigateBack}
              title="Назад"
            >
              <ArrowLeft size={17} />
            </button>
          )}

          <nav className="breadcrumbs" aria-label="Навигация">
            <button
              type="button"
              className={`crumb-btn ${
                currentTileId === null && !isEditingItem ? 'active' : ''
              }`}
              onClick={() => {
                setCurrentTileId(null);
                setActiveNoteId(null);
                setActiveChartId(null);
                setActiveAlbumId(null);
                setActiveBoardId(null);
                setSearchQuery('');
              }}
            >
              <Home size={15} />
              <span>Главная</span>
            </button>

            {breadcrumbs.map((tile, index) => {
              const isLast = index === breadcrumbs.length - 1 && !isEditingItem;
              return (
                <React.Fragment key={tile.id}>
                  <ChevronRight size={14} className="crumb-sep" />
                  <button
                    type="button"
                    className={`crumb-btn ${isLast ? 'active' : ''}`}
                    onClick={() => handleOpenTile(tile.id)}
                  >
                    {tile.title}
                  </button>
                </React.Fragment>
              );
            })}

            {isEditingItem && (
              <>
                <ChevronRight size={14} className="crumb-sep" />
                <span className="crumb-btn active">
                  {activeItemTitle || 'Без названия'}
                </span>
              </>
            )}
          </nav>
        </div>

        <div className="topbar-right">
          {!isEditingItem && (
            <div className="search-box">
              <Search size={15} className="search-icon" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск..."
                className="search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="icon-ghost-btn"
                  onClick={() => setSearchQuery('')}
                  title="Очистить"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          {!isEditingItem && (
            <button
              type="button"
              className="primary-btn"
              onClick={() => setWidgetPickerOpen(true)}
              title="Создать виджет"
            >
              <Plus size={16} />
              <span>Создать</span>
            </button>
          )}

          <div className="topbar-divider" />

          <button
            type="button"
            className="icon-btn"
            onClick={() => setDailySummaryOpen(true)}
            title="Сводка дня"
          >
            <BarChart3 size={16} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setBackupModalOpen(true)}
            title="Зашифрованный бэкап (экспорт / импорт)"
          >
            <Shield size={16} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={handleLock}
            title="Заблокировать (мастер-ключ)"
          >
            <Lock size={16} />
          </button>
        </div>
      </header>

      <main className={`main-content ${activeBoard ? 'main-content-full' : ''}`}>
        {activeNote ? (
          <NoteEditor
            note={activeNote}
            onUpdate={handleUpdateNote}
            onEditCover={(n) => setNoteBgTarget(n)}
            onTogglePinToHome={handleTogglePinToHome}
            onDelete={(id) => setConfirmDeleteNodeId(id)}
            onBack={() => setActiveNoteId(null)}
          />
        ) : activeChart ? (
          <ChartEditor
            chart={activeChart}
            onUpdate={handleUpdateChart}
            onDelete={(id) => setConfirmDeleteNodeId(id)}
            onBack={() => setActiveChartId(null)}
          />
        ) : activeAlbum ? (
          <AlbumEditor
            album={activeAlbum}
            onUpdate={handleUpdateAlbum}
            onTogglePinToHome={handleTogglePinToHome}
            onDelete={(id) => setConfirmDeleteNodeId(id)}
            onBack={() => setActiveAlbumId(null)}
          />
        ) : activeBoard ? (
          <BoardEditor
            board={activeBoard}
            onUpdate={handleUpdateBoard}
            onEditCover={(b) => setNoteBgTarget(b)}
            onTogglePinToHome={handleTogglePinToHome}
            onDelete={(id) => setConfirmDeleteNodeId(id)}
          />
        ) : (
          <div className="space-view">
            <div className="section-header">
              <h1 className="page-title">
                {searchQuery.trim()
                  ? `Поиск: «${searchQuery.trim()}»`
                  : currentTile
                  ? currentTile.title
                  : 'Моё пространство'}
              </h1>
              <span className="page-subtitle">
                {visibleTiles.length} плит. · {visibleItems.length} элем.
              </span>
            </div>

            {visibleTiles.length === 0 &&
            visibleItems.length === 0 &&
            pinnedHomeItems.length === 0 &&
            currentTileId === null ? (
              <div className="empty-state">
                <p>
                  {searchQuery.trim()
                    ? 'Ничего не найдено по вашему запросу.'
                    : 'Здесь пока пусто. Создайте плитку, чарт, альбом, дату или заметку.'}
                </p>
                {!searchQuery.trim() && (
                  <div className="empty-actions">
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() =>
                        setTileModalState({ open: true, editingTile: null })
                      }
                    >
                      <FolderPlus size={16} />
                      <span>Создать плитку</span>
                    </button>
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => setWidgetPickerOpen(true)}
                    >
                      <Plus size={16} />
                      <span>Создать виджет</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                {pinnedHomeItems.length > 0 && (
                  <section className="content-section">
                    <h2 className="section-label">Закреплено на главном экране</h2>
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragStart={(e) => handleDndStart(e, 'home')}
                      onDragEnd={(e) => handleDndEnd(e, 'home')}
                      onDragCancel={() => setActiveDragNode(null)}
                    >
                      <SortableContext
                        items={pinnedHomeItems.map((i) => i.id)}
                        strategy={rectSortingStrategy}
                      >
                        <div className="notes-grid">
                          {pinnedHomeItems.map((item) => (
                            <SortableCard key={`home-${item.id}`} id={item.id}>
                              {renderNodeCard(item, getPathLabel(item.parentId))}
                            </SortableCard>
                          ))}
                        </div>
                      </SortableContext>
                      <DragOverlay adjustScale={false}>
                        {activeDragNode?.scope === 'home' ? (
                          <div className="drag-overlay-card">
                            {renderNodeCard(
                              activeDragNode.node,
                              getPathLabel(activeDragNode.node.parentId)
                            )}
                          </div>
                        ) : null}
                      </DragOverlay>
                    </DndContext>
                  </section>
                )}

                {(visibleTiles.length > 0 || !searchQuery.trim()) && (
                  <section className="content-section">
                    <h2 className="section-label">Плитки</h2>
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragStart={(e) => handleDndStart(e, 'tile')}
                      onDragEnd={(e) => handleDndEnd(e, 'tile')}
                      onDragCancel={() => setActiveDragNode(null)}
                    >
                      <SortableContext
                        items={visibleTiles.map((t) => t.id)}
                        strategy={rectSortingStrategy}
                      >
                        <div className="tiles-grid">
                          {visibleTiles.map((tile) => (
                            <SortableCard key={tile.id} id={tile.id}>
                              {renderNodeCard(tile)}
                            </SortableCard>
                          ))}
                          {!searchQuery.trim() && (
                            <button
                              type="button"
                              className="add-item-card add-tile-card"
                              onClick={() =>
                                setTileModalState({ open: true, editingTile: null })
                              }
                              title="Создать плитку"
                            >
                              <div className="add-item-plus">
                                <FolderPlus size={20} strokeWidth={1.8} />
                              </div>
                              <span>Новая плитка</span>
                            </button>
                          )}
                        </div>
                      </SortableContext>
                      <DragOverlay adjustScale={false}>
                        {activeDragNode?.scope === 'tile' ? (
                          <div className="drag-overlay-card">
                            {renderNodeCard(activeDragNode.node)}
                          </div>
                        ) : null}
                      </DragOverlay>
                    </DndContext>
                  </section>
                )}

                {(visibleItems.length > 0 || !searchQuery.trim()) && (
                  <section className="content-section">
                    <h2 className="section-label">Виджеты</h2>
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragStart={(e) => handleDndStart(e, 'item')}
                      onDragEnd={(e) => handleDndEnd(e, 'item')}
                      onDragCancel={() => setActiveDragNode(null)}
                    >
                      <SortableContext
                        items={visibleItems.map((i) => i.id)}
                        strategy={rectSortingStrategy}
                      >
                        <div className="notes-grid">
                          {visibleItems.map((item) => (
                            <SortableCard key={item.id} id={item.id}>
                              {renderNodeCard(item)}
                            </SortableCard>
                          ))}

                          {!searchQuery.trim() && (
                            <AddItemCard
                              onOpenPicker={() => setWidgetPickerOpen(true)}
                            />
                          )}
                        </div>
                      </SortableContext>
                      <DragOverlay adjustScale={false}>
                        {activeDragNode?.scope === 'item' ? (
                          <div className="drag-overlay-card">
                            {renderNodeCard(activeDragNode.node)}
                          </div>
                        ) : null}
                      </DragOverlay>
                    </DndContext>
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {dailySummaryOpen && (
        <DailySummaryModal
          nodes={nodes}
          onClose={() => setDailySummaryOpen(false)}
        />
      )}

      {widgetPickerOpen && (
        <CreateWidgetModal
          onClose={() => setWidgetPickerOpen(false)}
          onCreateNote={handleCreateNote}
          onCreateChart={() => setChartModalOpen(true)}
          onCreateAlbum={handleCreateAlbum}
          onCreateTracker={() => setTrackerModalOpen(true)}
          onCreateStreak={() => setStreakModalOpen(true)}
          onCreateBoard={handleCreateBoard}
          onCreatePomodoro={() => setPomodoroModalOpen(true)}
          onCreateDeadline={() => setDeadlineModalOpen(true)}
          onCreateActivity={() => setActivityModalOpen(true)}
          onCreateTimer={() => setTimerModalOpen(true)}
          onCreateReminder={() => setReminderModalOpen(true)}
          onCreateCounter={() => setCounterModalOpen(true)}
        />
      )}

      {tileModalState.open && (
        <TileModal
          initialTile={tileModalState.editingTile}
          onClose={() => setTileModalState({ open: false, editingTile: null })}
          onSave={handleSaveTile}
        />
      )}

      {chartModalOpen && (
        <CreateChartModal
          onClose={() => setChartModalOpen(false)}
          onCreate={handleCreateChart}
        />
      )}

      {trackerModalOpen && (
        <CreateTrackerModal
          onClose={() => setTrackerModalOpen(false)}
          onCreate={handleCreateTracker}
        />
      )}

      {streakModalOpen && (
        <CreateStreakModal
          onClose={() => setStreakModalOpen(false)}
          onCreate={handleCreateStreak}
        />
      )}

      {pomodoroModalOpen && (
        <CreatePomodoroModal
          onClose={() => setPomodoroModalOpen(false)}
          onCreate={handleCreatePomodoro}
        />
      )}

      {deadlineModalOpen && (
        <CreateDeadlineModal
          onClose={() => setDeadlineModalOpen(false)}
          onCreate={handleCreateDeadline}
        />
      )}

      {activityModalOpen && (
        <CreateActivityModal
          onClose={() => setActivityModalOpen(false)}
          onCreate={handleCreateActivity}
        />
      )}

      {timerModalOpen && (
        <CreateTimerModal
          onClose={() => setTimerModalOpen(false)}
          onCreate={handleCreateTimer}
        />
      )}

      {reminderModalOpen && (
        <CreateReminderModal
          onClose={() => setReminderModalOpen(false)}
          onCreate={handleCreateReminder}
        />
      )}

      {counterModalOpen && (
        <CreateCounterModal
          onClose={() => setCounterModalOpen(false)}
          onCreate={handleCreateCounter}
        />
      )}

      {activeTracker && (
        <TrackerModal
          tracker={activeTracker}
          onClose={() => setActiveTrackerId(null)}
          onUpdate={handleUpdateTracker}
          onEditCover={(t) => setNoteBgTarget(t)}
        />
      )}

      {activeStreak && (
        <StreakModal
          streak={activeStreak}
          onClose={() => setActiveStreakId(null)}
          onUpdate={handleUpdateStreak}
          onEditCover={(s) => setNoteBgTarget(s)}
        />
      )}

      {activePomodoro && (
        <PomodoroModal
          pomodoro={activePomodoro}
          onClose={() => setActivePomodoroId(null)}
          onUpdate={handleUpdatePomodoro}
          onEditCover={(p) => setNoteBgTarget(p)}
          onTogglePinToIsland={handleTogglePinToIsland}
        />
      )}

      {activeDeadline && (
        <DeadlineModal
          deadline={activeDeadline}
          onClose={() => setActiveDeadlineId(null)}
          onUpdate={handleUpdateDeadline}
          onEditCover={(d) => setNoteBgTarget(d)}
        />
      )}

      {activeActivity && (
        <ActivityModal
          activity={activeActivity}
          onClose={() => setActiveActivityId(null)}
          onUpdate={handleUpdateActivity}
          onEditCover={(a) => setNoteBgTarget(a)}
          onTogglePinToIsland={handleTogglePinToIsland}
        />
      )}

      {activeTimer && (
        <TimerModal
          timer={activeTimer}
          onClose={() => setActiveTimerId(null)}
          onUpdate={handleUpdateTimer}
          onEditCover={(t) => setNoteBgTarget(t)}
          onTogglePinToHome={handleTogglePinToHome}
          onTogglePinToIsland={handleTogglePinToIsland}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      )}

      {activeReminder && (
        <ReminderModal
          reminder={activeReminder}
          onClose={() => setActiveReminderId(null)}
          onUpdate={handleUpdateReminder}
          onEditCover={(r) => setNoteBgTarget(r)}
          onTogglePinToHome={handleTogglePinToHome}
          onTogglePinToIsland={handleTogglePinToIsland}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      )}

      {activeCounter && (
        <CounterModal
          counter={activeCounter}
          onClose={() => setActiveCounterId(null)}
          onUpdate={handleUpdateCounter}
          onEditCover={(c) => setNoteBgTarget(c)}
          onTogglePinToHome={handleTogglePinToHome}
          onTogglePinToIsland={handleTogglePinToIsland}
          onDelete={(id) => setConfirmDeleteNodeId(id)}
        />
      )}

      {noteBgTarget && (
        <NoteBgModal
          note={noteBgTarget}
          onClose={() => setNoteBgTarget(null)}
          onSave={(coverImage) => {
            if (noteBgTarget.type === 'tracker') {
              handleUpdateTracker(noteBgTarget.id, { coverImage });
            } else if (noteBgTarget.type === 'streak') {
              handleUpdateStreak(noteBgTarget.id, { coverImage });
            } else if (noteBgTarget.type === 'board') {
              handleUpdateBoard(noteBgTarget.id, { coverImage });
            } else if (noteBgTarget.type === 'pomodoro') {
              handleUpdatePomodoro(noteBgTarget.id, { coverImage });
            } else if (noteBgTarget.type === 'deadline') {
              handleUpdateDeadline(noteBgTarget.id, { coverImage });
            } else if (noteBgTarget.type === 'activity') {
              handleUpdateActivity(noteBgTarget.id, { coverImage });
            } else if (noteBgTarget.type === 'timer') {
              handleUpdateTimer(noteBgTarget.id, { coverImage });
            } else if (noteBgTarget.type === 'reminder') {
              handleUpdateReminder(noteBgTarget.id, { coverImage });
            } else if (noteBgTarget.type === 'counter') {
              handleUpdateCounter(noteBgTarget.id, { coverImage });
            } else {
              handleUpdateNote(noteBgTarget.id, { coverImage });
            }
            setNoteBgTarget(null);
          }}
        />
      )}

      {confirmTargetNode && (
        <ConfirmModal
          title={`Удалить «${confirmTargetNode.title || 'Без названия'}»?`}
          message={
            confirmTargetNode.type === 'tile'
              ? 'Плитка и все вложенные в неё разделы, заметки, чарты и альбомы будут удалены.'
              : 'Это действие нельзя отменить.'
          }
          onConfirm={handleConfirmDeleteNode}
          onCancel={() => setConfirmDeleteNodeId(null)}
        />
      )}

      {backupModalOpen && (
        <BackupModal
          onExportEncrypted={async () => {
            if (!sessionCrypto) return null;
            await flushVaultSave();
            const vault = await encryptNodes(
              sessionCrypto.key,
              sessionCrypto.salt,
              nodes
            );
            const blobIds = collectReferencedBlobIds(nodes);
            const blobs: Record<string, string> = {};
            for (const id of blobIds) {
              const raw = await loadRawBlob(id);
              if (raw) blobs[id] = toBase64(raw);
            }
            return {
              ...vault,
              version: 2,
              blobs: Object.keys(blobs).length > 0 ? blobs : undefined,
            };
          }}
          onImportDecrypted={async (importedNodes, backupKey) => {
            if (!sessionCrypto) return;
            const blobIds = collectReferencedBlobIds(importedNodes);
            for (const id of blobIds) {
              const raw = await loadRawBlob(id);
              if (raw) {
                try {
                  const plain = await decryptBytes(backupKey, raw);
                  const reEncrypted = await encryptBytes(sessionCrypto.key, plain);
                  await saveRawBlob(id, reEncrypted);
                } catch {
                  // already encrypted with session key
                }
              }
            }
            const { nodes: migratedNodes } = await migrateNodesToBlobs(
              sessionCrypto.key,
              importedNodes
            );
            setActiveBlobKey(sessionCrypto.key);
            setNodes(migratedNodes);
            setCurrentTileId(null);
            setActiveNoteId(null);
            setActiveChartId(null);
            setActiveAlbumId(null);
            setSearchQuery('');
          }}
          onClose={() => setBackupModalOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
