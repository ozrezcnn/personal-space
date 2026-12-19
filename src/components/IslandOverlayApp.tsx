import React, { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import {
  LogicalPosition,
  LogicalSize,
  currentMonitor,
  getCurrentWindow,
  primaryMonitor,
} from '@tauri-apps/api/window';
import type { ActivityPatch } from './ActivityCard';
import type { CounterPatch } from './CounterCard';
import {
  IslandContent,
  type AppLimitAlertInfo,
  type IslandItem,
  type QuickTimerState,
} from './IslandContent';
import type { PomodoroPatch } from '../utils/pomodoroActions';
import type { TimerPatch } from '../utils/timerActions';
import type { ReminderPatch } from '../utils/reminderActions';

const TAURI_ISLAND_POS_KEY = 'personal-space-tauri-island-pos-v1';
const EDGE_MARGIN = 12;
const EDGE_DOCK_ENTER = 28;
const EDGE_DOCK_EXIT = 78;

export interface IslandSyncPayload {
  items: IslandItem[];
  pathLabels: Record<string, string>;
  appLimitAlert?: AppLimitAlertInfo | null;
  quickTimer?: QuickTimerState | null;
}

export type IslandActionPayload =
  | {
      type: 'update';
      id: string;
      patch:
        | PomodoroPatch
        | ActivityPatch
        | TimerPatch
        | ReminderPatch
        | CounterPatch;
    }
  | { type: 'unpin'; id: string }
  | { type: 'open'; id: string }
  | { type: 'dismiss-limit-alert' }
  | { type: 'quick-timer'; quickTimer: QuickTimerState | null };

interface SavedScreenPos {
  x: number;
  y: number;
  dock?: 'left' | 'right';
}

const loadSavedScreenPos = (): SavedScreenPos | null => {
  try {
    const raw = localStorage.getItem(TAURI_ISLAND_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedScreenPos>;
    if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
      return {
        x: parsed.x,
        y: parsed.y,
        dock:
          parsed.dock === 'left' || parsed.dock === 'right'
            ? parsed.dock
            : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
};

const saveScreenPos = (pos: SavedScreenPos | null) => {
  try {
    if (pos === null) {
      localStorage.removeItem(TAURI_ISLAND_POS_KEY);
    } else {
      localStorage.setItem(TAURI_ISLAND_POS_KEY, JSON.stringify(pos));
    }
  } catch {
    // Ignore storage errors
  }
};

function getOverlayDimensions(
  items: IslandItem[],
  expanded: boolean,
  isVertical: boolean,
  hasLimitAlert: boolean,
  hasQuickTimer: boolean,
  aiOpen: boolean,
  aiPanelState: { hasResponse: boolean; settingsOpen: boolean; hasSource: boolean }
): { w: number; h: number } {
  const pomoCount = items.filter((i) => i.type === 'pomodoro').length;
  const actCount = items.filter((i) => i.type === 'activity').length;
  const timerCount = items.filter((i) => i.type === 'timer').length;
  const remCount = items.filter((i) => i.type === 'reminder').length;
  const counterCount = items.filter((i) => i.type === 'counter').length;
  const typeCount =
    (pomoCount > 0 ? 1 : 0) +
    (actCount > 0 ? 1 : 0) +
    (timerCount > 0 ? 1 : 0) +
    (remCount > 0 ? 1 : 0);

  const counterPillExtraW = counterCount > 0 ? (typeCount > 0 ? 48 : 80) : 0;
  const counterPillExtraH = counterCount > 0 ? 44 : 0;

  if (!expanded) {
    if (isVertical) {
      const baseH =
        typeCount >= 4
          ? 360
          : typeCount === 3
            ? 286
            : typeCount === 2
              ? 210
              : typeCount === 1
                ? 140
                : 72;
      return {
        w: 68,
        h:
          baseH +
          26 +
          counterPillExtraH +
          (hasLimitAlert ? 56 : 0) +
          (hasQuickTimer ? 56 : 0),
      };
    }
    const baseW =
      typeCount >= 4
        ? 560
        : typeCount === 3
          ? 464
          : typeCount === 2
            ? 356
            : typeCount === 1
              ? 288
              : hasLimitAlert
                ? 300
                : hasQuickTimer
                  ? 220
                  : 72;
    return {
      w:
        baseW +
        28 +
        counterPillExtraW +
        (hasLimitAlert && typeCount > 0 ? 170 : 0) +
        (hasQuickTimer && (typeCount > 0 || counterCount > 0) ? 120 : 0),
      h: 48,
    };
  }

  if (aiOpen) {
    return {
      w: 390,
      h:
        134 +
        (aiPanelState.hasSource && !aiPanelState.hasResponse ? 32 : 0) +
        (aiPanelState.hasResponse ? 216 : 0) +
        (aiPanelState.settingsOpen ? 74 : 0),
    };
  }

  const quickBarExtraH = 52;
  const totalSections = typeCount + (counterCount > 0 ? 1 : 0);
  if (totalSections === 0) {
    return {
      w: 372,
      h: (hasLimitAlert ? 120 : 48) + quickBarExtraH,
    };
  }
  if (totalSections > 1) {
    let h = 44 + (hasLimitAlert ? 46 : 0) + quickBarExtraH;
    if (pomoCount > 0) h += 162 + (pomoCount > 1 ? 34 : 0);
    if (actCount > 0) h += 136 + (actCount > 1 ? 34 : 0);
    if (timerCount > 0) h += 150 + (timerCount > 1 ? 34 : 0);
    if (remCount > 0) h += 150 + (remCount > 1 ? 34 : 0);
    if (counterCount > 0) h += 136 + (counterCount > 1 ? 34 : 0);
    h += (totalSections - 1) * 20;
    return { w: 384, h };
  }

  if (counterCount > 0) {
    return {
      w: 372,
      h: (counterCount > 1 ? 246 : 208) + (hasLimitAlert ? 46 : 0) + quickBarExtraH,
    };
  }
  if (actCount > 0) {
    return {
      w: 372,
      h: (actCount > 1 ? 246 : 208) + (hasLimitAlert ? 46 : 0) + quickBarExtraH,
    };
  }
  if (timerCount > 0) {
    return {
      w: 372,
      h: (timerCount > 1 ? 276 : 236) + (hasLimitAlert ? 46 : 0) + quickBarExtraH,
    };
  }
  if (remCount > 0) {
    return {
      w: 372,
      h: (remCount > 1 ? 276 : 236) + (hasLimitAlert ? 46 : 0) + quickBarExtraH,
    };
  }

  return {
    w: 372,
    h: (pomoCount > 1 ? 286 : 246) + (hasLimitAlert ? 46 : 0) + quickBarExtraH,
  };
}

export const IslandOverlayApp: React.FC = () => {
  const [items, setItems] = useState<IslandItem[]>([]);
  const [pathLabels, setPathLabels] = useState<Record<string, string>>({});
  const [appLimitAlert, setAppLimitAlert] = useState<AppLimitAlertInfo | null>(
    null
  );
  const [quickTimer, setQuickTimer] = useState<QuickTimerState | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiForceOpen, setAiForceOpen] = useState(false);
  const [aiFocusTick, setAiFocusTick] = useState(0);
  const [aiEditCursor, setAiEditCursor] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [aiSelectionEvent, setAiSelectionEvent] = useState<{
    text: string;
    seq: number;
    autoApply?: boolean;
  } | null>(null);
  const [aiPanelState, setAiPanelState] = useState({
    hasResponse: false,
    settingsOpen: false,
    hasSource: false,
  });
  const [savedPos, setSavedPos] = useState<SavedScreenPos | null>(() =>
    loadSavedScreenPos()
  );
  const [layoutTick, setLayoutTick] = useState(0);
  const suppressClickRef = useRef(false);
  const savedPosRef = useRef<SavedScreenPos | null>(savedPos);
  const aiToggleStateRef = useRef({
    expanded: false,
    aiOpen: false,
    hasPinned: false,
  });
  aiToggleStateRef.current = {
    expanded,
    aiOpen,
    hasPinned:
      items.length > 0 || Boolean(appLimitAlert) || Boolean(quickTimer),
  };

  useEffect(() => {
    savedPosRef.current = savedPos;
  }, [savedPos]);

  const isVertical = Boolean(
    !expanded && savedPos && (savedPos.dock === 'left' || savedPos.dock === 'right')
  );

  // Sync with main window
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    let unlistenAi: (() => void) | undefined;
    let unlistenAiEdit: (() => void) | undefined;
    listen<IslandSyncPayload>('island-sync', (event) => {
      setItems(event.payload.items);
      setPathLabels(event.payload.pathLabels);
      setAppLimitAlert(event.payload.appLimitAlert ?? null);
      setQuickTimer(event.payload.quickTimer ?? null);
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
        emit('island-ready').catch(() => {});
      }
    });

    listen('island-ai-open', () => {
      const cur = aiToggleStateRef.current;
      if (cur.expanded && cur.aiOpen) {
        setExpanded(false);
        setAiOpen(false);
        setAiForceOpen(false);
        if (!cur.hasPinned) {
          getCurrentWindow().hide().catch(() => {});
        }
      } else {
        setExpanded(true);
        setAiOpen(true);
        setAiForceOpen(true);
        setAiEditCursor(null);
        setAiFocusTick((t) => t + 1);
        const win = getCurrentWindow();
        win.show().catch(() => {});
        win.setFocus().catch(() => {});
      }
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlistenAi = fn;
      }
    });

    listen<{ text: string; cursorX: number; cursorY: number }>(
      'island-ai-edit',
      (event) => {
        const payload = event.payload;
        setExpanded(true);
        setAiOpen(true);
        setAiForceOpen(true);
        setAiEditCursor({ x: payload.cursorX, y: payload.cursorY });
        setAiSelectionEvent({
          text: payload.text ?? '',
          seq: Date.now(),
          autoApply: true,
        });
        setAiFocusTick((t) => t + 1);
        const win = getCurrentWindow();
        win.show().catch(() => {});
        win.setFocus().catch(() => {});
      }
    ).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlistenAiEdit = fn;
      }
    });

    return () => {
      disposed = true;
      unlisten?.();
      unlistenAi?.();
      unlistenAiEdit?.();
    };
  }, []);

  const { w, h } = getOverlayDimensions(
    items,
    expanded,
    isVertical,
    Boolean(appLimitAlert),
    Boolean(quickTimer),
    aiOpen,
    aiPanelState
  );

  // Resize & position Tauri window when dimensions or layoutTick change
  useEffect(() => {
    const win = getCurrentWindow();
    let active = true;
    (async () => {
      try {
        await win.setSize(new LogicalSize(w, h));
        if (!active) return;

        const mon = (await currentMonitor()) ?? (await primaryMonitor());
        if (!mon || !active) return;
        const sf = mon.scaleFactor;
        const monX = mon.position.x / sf;
        const monY = mon.position.y / sf;
        const monW = mon.size.width / sf;
        const monH = mon.size.height / sf;

        const pos = savedPosRef.current;
        if (aiEditCursor && expanded && aiOpen) {
          const logX = aiEditCursor.x / sf - 24;
          const logY = aiEditCursor.y / sf + 14;
          const targetX = Math.min(
            Math.max(monX + EDGE_MARGIN, logX),
            monX + monW - w - EDGE_MARGIN
          );
          const fitsBelow = logY + h <= monY + monH - EDGE_MARGIN;
          const rawY = fitsBelow ? logY : aiEditCursor.y / sf - h - 14;
          const targetY = Math.min(
            Math.max(monY + EDGE_MARGIN, rawY),
            monY + monH - h - EDGE_MARGIN
          );
          await win.setPosition(
            new LogicalPosition(Math.round(targetX), Math.round(targetY))
          );
        } else if (!pos) {
          const cx = Math.round(monX + (monW - w) / 2);
          const cy = Math.round(monY + 12);
          await win.setPosition(new LogicalPosition(cx, cy));
        } else {
          let targetX = pos.x;
          if (pos.dock === 'left') {
            targetX = monX + EDGE_MARGIN;
          } else if (pos.dock === 'right') {
            targetX = monX + monW - w - EDGE_MARGIN;
          } else {
            targetX = Math.min(
              Math.max(monX + EDGE_MARGIN, targetX),
              monX + monW - w - EDGE_MARGIN
            );
          }
          const targetY = Math.min(
            Math.max(monY + EDGE_MARGIN, pos.y),
            monY + monH - h - EDGE_MARGIN
          );
          await win.setPosition(
            new LogicalPosition(Math.round(targetX), Math.round(targetY))
          );
        }
      } catch {
        // Ignore window positioning errors
      }
    })();

    return () => {
      active = false;
    };
  }, [w, h, layoutTick, aiEditCursor, expanded, aiOpen]);

  const sendUpdate = (
    id: string,
    patch:
      | PomodoroPatch
      | ActivityPatch
      | TimerPatch
      | ReminderPatch
      | CounterPatch
  ) => {
    emit<IslandActionPayload>('island-action', {
      type: 'update',
      id,
      patch,
    }).catch(() => {});
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, textarea, .island-ai-chat-feed')) return;

    const captureEl = e.currentTarget as HTMLElement;
    const pointerId = e.pointerId;
    const startScreenX = e.screenX;
    const startScreenY = e.screenY;
    let dragged = false;
    let disposed = false;

    const win = getCurrentWindow();
    const curW = w;
    const curH = h;

    let originX = savedPosRef.current?.x ?? 0;
    let originY = savedPosRef.current?.y ?? 12;
    let monX = 0;
    let monY = 0;
    let monW = window.screen.availWidth || 1920;
    let monH = window.screen.availHeight || 1080;
    let ready = false;
    let lastX = originX;
    let lastY = originY;

    (async () => {
      try {
        const mon = (await currentMonitor()) ?? (await primaryMonitor());
        const sf = mon?.scaleFactor ?? 1;
        if (mon) {
          monX = mon.position.x / sf;
          monY = mon.position.y / sf;
          monW = mon.size.width / sf;
          monH = mon.size.height / sf;
        }
        const pos = await win.outerPosition();
        if (!disposed) {
          originX = pos.x / sf;
          originY = pos.y / sf;
          lastX = originX;
          lastY = originY;
          ready = true;
        }
      } catch {
        ready = true;
      }
    })();

    try {
      captureEl.setPointerCapture(pointerId);
    } catch {
      // Ignore capture errors
    }

    const onMove = (me: PointerEvent) => {
      if (!ready) return;
      const dx = me.screenX - startScreenX;
      const dy = me.screenY - startScreenY;
      if (!dragged && Math.hypot(dx, dy) >= 5) {
        dragged = true;
        suppressClickRef.current = true;
      }
      if (!dragged) return;

      const nx = Math.min(
        Math.max(monX + EDGE_MARGIN, originX + dx),
        monX + monW - curW - EDGE_MARGIN
      );
      const ny = Math.min(
        Math.max(monY + EDGE_MARGIN, originY + dy),
        monY + monH - curH - EDGE_MARGIN
      );
      lastX = nx;
      lastY = ny;
      win
        .setPosition(new LogicalPosition(Math.round(nx), Math.round(ny)))
        .catch(() => {});
    };

    const cleanup = () => {
      disposed = true;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (captureEl.hasPointerCapture(pointerId)) {
          captureEl.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore
      }
    };

    const onUp = () => {
      cleanup();
      if (!dragged) return;

      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 150);

      const prevDock = savedPosRef.current?.dock;
      let dock: 'left' | 'right' | undefined;
      if (!expanded) {
        if (prevDock === 'left') {
          dock = lastX <= monX + EDGE_DOCK_EXIT ? 'left' : undefined;
        } else if (prevDock === 'right') {
          dock =
            lastX + curW >= monX + monW - EDGE_DOCK_EXIT ? 'right' : undefined;
        } else if (lastX <= monX + EDGE_DOCK_ENTER) {
          dock = 'left';
        } else if (lastX + curW >= monX + monW - EDGE_DOCK_ENTER) {
          dock = 'right';
        }
      }

      const next: SavedScreenPos = {
        x: Math.round(lastX),
        y: Math.round(lastY),
        dock,
      };
      saveScreenPos(next);
      savedPosRef.current = next;

      if (dock !== prevDock || dock !== undefined) {
        setSavedPos(next);
        setLayoutTick((t) => t + 1);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleResetPosition = () => {
    saveScreenPos(null);
    savedPosRef.current = null;
    setSavedPos(null);
    setLayoutTick((t) => t + 1);
  };

  if (items.length === 0 && !appLimitAlert && !quickTimer && !aiForceOpen) {
    return <div className="island-overlay-root" />;
  }

  const rootDockClass = !expanded
    ? savedPos?.dock === 'left'
      ? 'dock-left'
      : savedPos?.dock === 'right'
        ? 'dock-right'
        : 'is-horizontal'
    : '';

  return (
    <div className={`island-overlay-root ${rootDockClass}`}>
      <IslandContent
        items={items}
        expanded={expanded}
        isVertical={isVertical}
        suppressClickRef={suppressClickRef}
        hasSavedPos={Boolean(savedPos)}
        getPathLabel={(item) =>
          item.parentId ? pathLabels[item.parentId] : undefined
        }
        onExpand={() => setExpanded(true)}
        onCollapse={() => {
          setExpanded(false);
          setAiOpen(false);
          setAiForceOpen(false);
          setAiEditCursor(null);
          if (items.length === 0 && !appLimitAlert && !quickTimer) {
            getCurrentWindow().hide().catch(() => {});
          }
        }}
        onPointerDown={handlePointerDown}
        onResetPosition={handleResetPosition}
        onUpdatePomodoro={sendUpdate}
        onUpdateActivity={sendUpdate}
        onUpdateTimer={sendUpdate}
        onUpdateReminder={sendUpdate}
        onUpdateCounter={sendUpdate}
        appLimitAlert={appLimitAlert}
        onDismissAppLimitAlert={() => {
          emit<IslandActionPayload>('island-action', {
            type: 'dismiss-limit-alert',
          }).catch(() => {});
        }}
        quickTimer={quickTimer}
        onChangeQuickTimer={(next) => {
          setQuickTimer(next);
          emit<IslandActionPayload>('island-action', {
            type: 'quick-timer',
            quickTimer: next,
          }).catch(() => {});
        }}
        aiOpen={aiOpen}
        onOpenAi={() => {
          setAiOpen(true);
          setExpanded(true);
          setAiFocusTick((t) => t + 1);
          getCurrentWindow().setFocus().catch(() => {});
        }}
        onCloseAi={() => {
          setAiOpen(false);
          setAiEditCursor(null);
        }}
        aiFocusTick={aiFocusTick}
        aiSelectionEvent={aiSelectionEvent}
        onApplyToWindow={async (text) => {
          setExpanded(false);
          setAiOpen(false);
          setAiForceOpen(false);
          setAiEditCursor(null);
          if (!aiToggleStateRef.current.hasPinned) {
            await getCurrentWindow().hide().catch(() => {});
          }
          await invoke('paste_text_to_prev_window', { text }).catch(() => {});
        }}
        onRequestWindowFocus={() => {
          getCurrentWindow().setFocus().catch(() => {});
        }}
        onAiPanelStateChange={setAiPanelState}
        onOpenItem={(id) => {
          emit<IslandActionPayload>('island-action', {
            type: 'open',
            id,
          }).catch(() => {});
        }}
        onUnpinFromIsland={(id) => {
          emit<IslandActionPayload>('island-action', {
            type: 'unpin',
            id,
          }).catch(() => {});
        }}
      />
    </div>
  );
};
