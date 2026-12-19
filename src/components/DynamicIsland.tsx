import React, { useEffect, useRef, useState } from 'react';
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

const ISLAND_POS_KEY = 'personal-space-island-pos-v1';
const EDGE_DOCK_THRESHOLD = 28;
const EDGE_MARGIN = 10;

interface IslandPos {
  x: number;
  y: number;
  dock?: 'left' | 'right';
}

const loadSavedPos = (): IslandPos | null => {
  try {
    const raw = localStorage.getItem(ISLAND_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<IslandPos>;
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

const savePos = (pos: IslandPos | null) => {
  try {
    if (pos === null) {
      localStorage.removeItem(ISLAND_POS_KEY);
    } else {
      localStorage.setItem(ISLAND_POS_KEY, JSON.stringify(pos));
    }
  } catch {
    // Ignore storage errors
  }
};

const clampPos = (
  pos: IslandPos,
  elWidth: number,
  elHeight: number
): IslandPos => {
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - elWidth - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, window.innerHeight - elHeight - EDGE_MARGIN);
  return {
    ...pos,
    x: Math.min(Math.max(EDGE_MARGIN, pos.x), maxX),
    y: Math.min(Math.max(EDGE_MARGIN, pos.y), maxY),
  };
};

interface DynamicIslandProps {
  items: IslandItem[];
  getPathLabel: (parentId: string | null) => string | undefined;
  onUpdatePomodoro: (id: string, patch: PomodoroPatch) => void;
  onUpdateActivity: (id: string, patch: ActivityPatch) => void;
  onUpdateTimer: (id: string, patch: TimerPatch) => void;
  onUpdateReminder: (id: string, patch: ReminderPatch) => void;
  onUpdateCounter: (id: string, patch: CounterPatch) => void;
  appLimitAlert?: AppLimitAlertInfo | null;
  onDismissAppLimitAlert?: () => void;
  quickTimer?: QuickTimerState | null;
  onChangeQuickTimer?: (next: QuickTimerState | null) => void;
  onOpenItem: (id: string) => void;
  onUnpinFromIsland: (id: string) => void;
}

export const DynamicIsland: React.FC<DynamicIslandProps> = ({
  items,
  getPathLabel,
  onUpdatePomodoro,
  onUpdateActivity,
  onUpdateTimer,
  onUpdateReminder,
  onUpdateCounter,
  appLimitAlert,
  onDismissAppLimitAlert,
  quickTimer,
  onChangeQuickTimer,
  onOpenItem,
  onUnpinFromIsland,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiFocusTick, setAiFocusTick] = useState(0);
  const [pos, setPos] = useState<IslandPos | null>(() => loadSavedPos());
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    if (!expanded) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setExpanded(false);
        setAiOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [expanded]);

  useEffect(() => {
    const onResize = () => {
      setPos((prev) => {
        if (!prev || !containerRef.current) return prev;
        const rect = containerRef.current.getBoundingClientRect();
        const clamped = clampPos(prev, rect.width, rect.height);
        savePos(clamped);
        return clamped;
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (items.length === 0 && !appLimitAlert && !quickTimer) return null;

  const isVertical = Boolean(
    pos && (pos.dock === 'left' || pos.dock === 'right')
  );

  const handleResetPosition = () => {
    setPos(null);
    savePos(null);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, textarea, .island-ai-chat-feed')) return;

    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = rect.left;
    const origY = rect.top;
    let moved = false;
    let currentDock = pos?.dock;

    const onPointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 5) return;

      if (!moved) {
        moved = true;
        suppressClickRef.current = true;
        setIsDragging(true);
      }

      const currentRect = el.getBoundingClientRect();
      const vw = window.innerWidth;

      if (currentDock === 'left') {
        if (moveEvent.clientX > 110) {
          currentDock = undefined;
        }
      } else if (currentDock === 'right') {
        if (moveEvent.clientX < vw - 110) {
          currentDock = undefined;
        }
      } else {
        if (origX + dx <= EDGE_DOCK_THRESHOLD || moveEvent.clientX <= 48) {
          currentDock = 'left';
        } else if (
          origX + dx >= vw - currentRect.width - EDGE_DOCK_THRESHOLD ||
          moveEvent.clientX >= vw - 48
        ) {
          currentDock = 'right';
        }
      }

      const targetX =
        currentDock === 'left'
          ? EDGE_MARGIN
          : currentDock === 'right'
            ? Math.max(EDGE_MARGIN, vw - currentRect.width - EDGE_MARGIN)
            : origX + dx;

      const next = clampPos(
        { x: targetX, y: origY + dy, dock: currentDock },
        currentRect.width,
        currentRect.height
      );

      setPos(next);
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      if (moved) {
        setIsDragging(false);
        setPos((latest) => {
          if (!latest) return latest;
          const currentRect = el.getBoundingClientRect();
          const finalPos: IslandPos =
            latest.dock === 'left'
              ? { ...latest, x: EDGE_MARGIN }
              : latest.dock === 'right'
                ? {
                    ...latest,
                    x: Math.max(
                      EDGE_MARGIN,
                      window.innerWidth - currentRect.width - EDGE_MARGIN
                    ),
                  }
                : latest;
          savePos(finalPos);
          return finalPos;
        });
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 60);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const wrapStyle: React.CSSProperties | undefined = pos
    ? (() => {
        const clampedY = expanded
          ? Math.min(pos.y, Math.max(EDGE_MARGIN, window.innerHeight - 380))
          : pos.y;

        if (pos.dock === 'right') {
          return {
            right: `${EDGE_MARGIN}px`,
            left: 'auto',
            top: `${clampedY}px`,
            transform: 'none',
          };
        }
        if (pos.dock === 'left') {
          return {
            left: `${EDGE_MARGIN}px`,
            top: `${clampedY}px`,
            transform: 'none',
          };
        }
        const clampedX = expanded
          ? Math.min(pos.x, Math.max(EDGE_MARGIN, window.innerWidth - 386))
          : pos.x;
        return {
          left: `${clampedX}px`,
          top: `${clampedY}px`,
          transform: 'none',
        };
      })()
    : undefined;

  return (
    <div
      ref={containerRef}
      style={wrapStyle}
      className={`dynamic-island-wrap ${expanded ? 'is-expanded' : ''} ${
        isDragging ? 'is-dragging' : ''
      }`}
    >
      <IslandContent
        items={items}
        expanded={expanded}
        isVertical={isVertical}
        suppressClickRef={suppressClickRef}
        hasSavedPos={Boolean(pos)}
        getPathLabel={(item) => getPathLabel(item.parentId)}
        onExpand={() => setExpanded(true)}
        onCollapse={() => {
          setExpanded(false);
          setAiOpen(false);
        }}
        onPointerDown={handlePointerDown}
        onResetPosition={handleResetPosition}
        onUpdatePomodoro={onUpdatePomodoro}
        onUpdateActivity={onUpdateActivity}
        onUpdateTimer={onUpdateTimer}
        onUpdateReminder={onUpdateReminder}
        onUpdateCounter={onUpdateCounter}
        appLimitAlert={appLimitAlert}
        onDismissAppLimitAlert={onDismissAppLimitAlert}
        quickTimer={quickTimer}
        onChangeQuickTimer={onChangeQuickTimer}
        aiOpen={aiOpen}
        onOpenAi={() => {
          setAiOpen(true);
          setExpanded(true);
          setAiFocusTick((t) => t + 1);
        }}
        onCloseAi={() => setAiOpen(false)}
        aiFocusTick={aiFocusTick}
        onOpenItem={onOpenItem}
        onUnpinFromIsland={onUnpinFromIsland}
      />
    </div>
  );
};
