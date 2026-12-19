import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CalendarClock,
  ChevronRight,
  Columns3,
  FolderPlus,
  FilePlus,
  Home,
  Images,
  Lock,
  Moon,
  Search,
  Shield,
  ShieldCheck,
  Sun,
  Timer,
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
  AlbumNode,
  BoardNode,
  ChartNode,
  NoteNode,
  PomodoroNode,
  SpaceNode,
  StreakNode,
  TileNode,
  TrackerNode,
} from './types';
import { LockScreen } from './components/LockScreen';
import { TileCard } from './components/TileCard';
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
import { DynamicIsland } from './components/DynamicIsland';
import { AddItemCard } from './components/AddItemCard';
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
  const [searchQuery, setSearchQuery] = useState('');

  const [tileModalState, setTileModalState] = useState<{
    open: boolean;
    editingTile: TileNode | null;
  }>({ open: false, editingTile: null });
  const [noteBgTarget, setNoteBgTarget] = useState<
    NoteNode | TrackerNode | StreakNode | BoardNode | PomodoroNode | null
  >(null);
  const [chartModalOpen, setChartModalOpen] = useState(false);
  const [trackerModalOpen, setTrackerModalOpen] = useState(false);
  const [streakModalOpen, setStreakModalOpen] = useState(false);
  const [pomodoroModalOpen, setPomodoroModalOpen] = useState(false);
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

  const pinnedHomeItems = useMemo(() => {
    if (currentTileId !== null || searchQuery.trim()) return [];
    return Object.values(nodes)
      .filter((n) => n.pinnedToHome && n.parentId !== null)
      .sort((a, b) => {
        const homeDiff = (a.homeOrder ?? 0) - (b.homeOrder ?? 0);
        if (homeDiff !== 0) return homeDiff;
        return a.createdAt - b.createdAt;
      });
  }, [nodes, currentTileId, searchQuery]);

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
          | PomodoroNode => n.type !== 'tile'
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

  const islandPomodoros = useMemo(
    () =>
      Object.values(nodes).filter(
        (n): n is PomodoroNode =>
          n.type === 'pomodoro' && Boolean(n.pinnedToIsland)
      ),
    [nodes]
  );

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
        'title' | 'startedAt' | 'goalDays' | 'icon' | 'accentColor' | 'coverImage' | 'history'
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
      <DynamicIsland
        items={islandPomodoros}
        getPathLabel={getPathLabel}
        onUpdatePomodoro={handleUpdatePomodoro}
        onOpenPomodoro={(id) => setActivePomodoroId(id)}
        onUnpinFromIsland={handleTogglePinToIsland}
      />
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
            <>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => setTileModalState({ open: true, editingTile: null })}
              >
                <FolderPlus size={16} />
                <span>Плитка</span>
              </button>

              <button
                type="button"
                className="ghost-btn"
                onClick={() => setChartModalOpen(true)}
              >
                <Activity size={16} />
                <span>Чарт</span>
              </button>

              <button
                type="button"
                className="ghost-btn"
                onClick={handleCreateAlbum}
              >
                <Images size={16} />
                <span>Альбом</span>
              </button>

              <button
                type="button"
                className="ghost-btn"
                onClick={() => setTrackerModalOpen(true)}
              >
                <CalendarClock size={16} />
                <span>Дата</span>
              </button>

              <button
                type="button"
                className="ghost-btn"
                onClick={() => setStreakModalOpen(true)}
              >
                <ShieldCheck size={16} />
                <span>Счётчик</span>
              </button>

              <button
                type="button"
                className="ghost-btn"
                onClick={handleCreateBoard}
              >
                <Columns3 size={16} />
                <span>Канбан</span>
              </button>

              <button
                type="button"
                className="ghost-btn"
                onClick={() => setPomodoroModalOpen(true)}
              >
                <Timer size={16} />
                <span>Фокус</span>
              </button>

              <button
                type="button"
                className="primary-btn"
                onClick={handleCreateNote}
              >
                <FilePlus size={16} />
                <span>Заметка</span>
              </button>
            </>
          )}

          <div className="topbar-divider" />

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
                      className="ghost-btn"
                      onClick={() => setChartModalOpen(true)}
                    >
                      <Activity size={16} />
                      <span>Создать чарт</span>
                    </button>
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={handleCreateAlbum}
                    >
                      <Images size={16} />
                      <span>Создать альбом</span>
                    </button>
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() => setTrackerModalOpen(true)}
                    >
                      <CalendarClock size={16} />
                      <span>Создать дату</span>
                    </button>
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() => setStreakModalOpen(true)}
                    >
                      <ShieldCheck size={16} />
                      <span>Создать счётчик</span>
                    </button>
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={handleCreateBoard}
                    >
                      <Columns3 size={16} />
                      <span>Создать канбан</span>
                    </button>
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() => setPomodoroModalOpen(true)}
                    >
                      <Timer size={16} />
                      <span>Создать фокус</span>
                    </button>
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={handleCreateNote}
                    >
                      <FilePlus size={16} />
                      <span>Создать заметку</span>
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

                {visibleTiles.length > 0 && (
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

                {(visibleItems.length > 0 ||
                  (currentTileId !== null && !searchQuery.trim())) && (
                  <section className="content-section">
                    <h2 className="section-label">Заметки, чарты, альбомы и даты</h2>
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

                          {currentTileId !== null && !searchQuery.trim() && (
                            <AddItemCard
                              onCreateNote={handleCreateNote}
                              onCreateChart={() => setChartModalOpen(true)}
                              onCreateAlbum={handleCreateAlbum}
                              onCreateTracker={() => setTrackerModalOpen(true)}
                              onCreateStreak={() => setStreakModalOpen(true)}
                              onCreateBoard={handleCreateBoard}
                              onCreatePomodoro={() => setPomodoroModalOpen(true)}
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
