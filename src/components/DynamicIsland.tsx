import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronUp,
  Coffee,
  ExternalLink,
  LocateFixed,
  Pause,
  Play,
  Timer,
  X,
} from 'lucide-react';
import type { PomodoroNode } from '../types';
import {
  checkPomodoroTickCompletion,
  createEndBreakPatch,
  createFinishFocusPatch,
  createPausePatch,
  createStartBreakPatch,
  createStartPatch,
  getPomodoroMetrics,
  type PomodoroPatch,
} from '../utils/pomodoroActions';
import {
  formatTimerClock,
  formatTotalWorkCompact,
  toLocalDateKey,
} from '../utils/relativeTime';

const BREAK_ORANGE = '#fb923c';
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
  items: PomodoroNode[];
  getPathLabel: (parentId: string | null) => string | undefined;
  onUpdatePomodoro: (id: string, patch: PomodoroPatch) => void;
  onOpenPomodoro: (id: string) => void;
  onUnpinFromIsland: (id: string) => void;
}

export const DynamicIsland: React.FC<DynamicIslandProps> = ({
  items,
  getPathLabel,
  onUpdatePomodoro,
  onOpenPomodoro,
  onUnpinFromIsland,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pos, setPos] = useState<IslandPos | null>(() => loadSavedPos());
  const [isDragging, setIsDragging] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const focusNotifiedIdsRef = useRef<Set<string>>(new Set());
  const containerRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);

  const hasAnyRunning = items.some((item) => item.status === 'running');

  useEffect(() => {
    if (!hasAnyRunning) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      for (const item of items) {
        checkPomodoroTickCompletion(
          item,
          t,
          focusNotifiedIdsRef.current,
          onUpdatePomodoro
        );
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [hasAnyRunning, items, onUpdatePomodoro]);

  useEffect(() => {
    if (!expanded) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setExpanded(false);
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

  if (items.length === 0) return null;

  const active =
    items.find((i) => i.id === selectedId) ||
    items.find((i) => i.status === 'running') ||
    items[0];

  const {
    isRunning,
    isBreak,
    focusTargetMs,
    breakTargetMs,
    currentElapsedMs,
    remainingBreakMs,
    liveTotalFocusMs,
  } = getPomodoroMetrics(active, now);

  const todayKey = toLocalDateKey(now);
  const todayCompletedFocusMs = active.history
    .filter((s) => s.kind === 'focus' && toLocalDateKey(s.endedAt) === todayKey)
    .reduce((sum, s) => sum + s.durationMs, 0);
  const liveTodayFocusMs =
    todayCompletedFocusMs + (!isBreak ? currentElapsedMs : 0);

  const focusColor = active.accentColor || '#34d399';
  const activeColor = isBreak ? BREAK_ORANGE : focusColor;
  const progressPct = isBreak
    ? Math.min(100, Math.round((remainingBreakMs / breakTargetMs) * 100))
    : Math.min(100, Math.round((currentElapsedMs / focusTargetMs) * 100));

  const pathLabel = getPathLabel(active.parentId);
  const clockStr = isBreak
    ? formatTimerClock(remainingBreakMs)
    : formatTimerClock(currentElapsedMs);

  const statusLabel = isBreak
    ? isRunning
      ? 'Перерыв'
      : 'Пауза (отдых)'
    : isRunning
      ? 'В работе'
      : active.status === 'paused'
        ? 'Пауза'
        : 'Готов';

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
    if (target.closest('button')) return;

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

      // Hysteresis so shrinking from horizontal -> vertical never flip-flops at the edge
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
          ? Math.min(pos.y, Math.max(EDGE_MARGIN, window.innerHeight - 250))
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
          ? Math.min(pos.x, Math.max(EDGE_MARGIN, window.innerWidth - 366))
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
      {!expanded ? (
        <div
          className={`dynamic-island-pill ${isRunning ? 'is-running' : ''} ${
            isBreak ? 'is-break' : ''
          } ${isVertical ? 'is-vertical' : ''}`}
          onPointerDown={handlePointerDown}
          onClick={() => {
            if (suppressClickRef.current) return;
            setExpanded(true);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setExpanded(true);
            }
          }}
          title="Перетащите или нажмите, чтобы раскрыть Dynamic Island"
        >
          <span
            className={`island-live-dot ${isRunning ? 'pulsing' : ''}`}
            style={{ backgroundColor: activeColor }}
          />

          <span className="island-emoji">
            {active.icon || <Timer size={14} />}
          </span>

          {!isVertical && (
            <span className="island-pill-title">{active.title}</span>
          )}

          <span
            className="island-pill-clock"
            style={{ color: isBreak ? BREAK_ORANGE : focusColor }}
          >
            {clockStr}
          </span>

          {items.length > 1 && (
            <span className="island-more-badge">+{items.length - 1}</span>
          )}

          <button
            type="button"
            className="island-pill-action"
            onClick={(e) => {
              e.stopPropagation();
              const ts = Date.now();
              setNow(ts);
              if (isRunning) {
                onUpdatePomodoro(active.id, createPausePatch(active, ts));
              } else {
                onUpdatePomodoro(active.id, createStartPatch(ts));
              }
            }}
            title={isRunning ? 'Пауза' : 'Начать'}
          >
            {isRunning ? <Pause size={12} /> : <Play size={12} />}
          </button>
        </div>
      ) : (
        <div className={`dynamic-island-card ${isBreak ? 'is-break' : ''}`}>
          {items.length > 1 && (
            <div className="island-switcher">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`island-switch-btn ${
                    item.id === active.id ? 'active' : ''
                  }`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <span>{item.icon || '🍅'}</span>
                  <span>{item.title}</span>
                </button>
              ))}
            </div>
          )}

          <div
            className="island-card-header island-drag-handle"
            onPointerDown={handlePointerDown}
            title="Перетащить Dynamic Island"
          >
            <div className="island-card-title-wrap">
              <span className="island-card-emoji">
                {active.icon || <Timer size={16} />}
              </span>
              <div className="island-card-titles">
                {pathLabel && (
                  <span className="island-card-path">{pathLabel}</span>
                )}
                <strong className="island-card-title">{active.title}</strong>
              </div>
            </div>

            <div className="island-card-top-btns">
              {pos && (
                <button
                  type="button"
                  className="island-icon-btn"
                  onClick={handleResetPosition}
                  title="Сбросить позицию по центру"
                >
                  <LocateFixed size={13} />
                </button>
              )}
              <button
                type="button"
                className="island-icon-btn"
                onClick={() => {
                  onOpenPomodoro(active.id);
                  setExpanded(false);
                }}
                title="Открыть статистику и настройки"
              >
                <ExternalLink size={13} />
              </button>
              <button
                type="button"
                className="island-icon-btn danger"
                onClick={() => onUnpinFromIsland(active.id)}
                title="Убрать из Dynamic Island"
              >
                <X size={13} />
              </button>
              <button
                type="button"
                className="island-icon-btn"
                onClick={() => setExpanded(false)}
                title="Свернуть"
              >
                <ChevronUp size={14} />
              </button>
            </div>
          </div>

          <div className="island-card-metrics">
            <div className="island-card-clock-wrap">
              <span
                className="island-card-clock"
                style={{ color: isBreak ? BREAK_ORANGE : focusColor }}
              >
                {clockStr}
              </span>
              <span
                className="island-status-tag"
                style={{
                  color: activeColor,
                  borderColor: `${activeColor}44`,
                  background: `${activeColor}18`,
                }}
              >
                {statusLabel}
              </span>
            </div>

            <div className="island-totals">
              <span>
                Сегодня:{' '}
                <strong>{formatTotalWorkCompact(liveTodayFocusMs)}</strong>
              </span>
              <span>
                Всего:{' '}
                <strong>{formatTotalWorkCompact(liveTotalFocusMs)}</strong>
              </span>
            </div>
          </div>

          <div className="island-progress-bar">
            <div
              className="island-progress-fill"
              style={{
                width: `${progressPct}%`,
                backgroundColor: activeColor,
              }}
            />
          </div>

          <div className="island-controls">
            {isBreak ? (
              <>
                {isRunning ? (
                  <button
                    type="button"
                    className="island-ctrl-btn"
                    onClick={() => {
                      const ts = Date.now();
                      setNow(ts);
                      onUpdatePomodoro(active.id, createPausePatch(active, ts));
                    }}
                  >
                    <Pause size={13} />
                    <span>Пауза</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="island-ctrl-btn"
                    style={{
                      color: BREAK_ORANGE,
                      borderColor: 'rgba(251, 146, 60, 0.45)',
                    }}
                    onClick={() => {
                      const ts = Date.now();
                      setNow(ts);
                      onUpdatePomodoro(active.id, createStartPatch(ts));
                    }}
                  >
                    <Play size={13} />
                    <span>Продолжить</span>
                  </button>
                )}
                <button
                  type="button"
                  className="island-ctrl-btn"
                  onClick={() => {
                    const ts = Date.now();
                    setNow(ts);
                    onUpdatePomodoro(active.id, createEndBreakPatch());
                  }}
                >
                  <Check size={13} />
                  <span>К работе</span>
                </button>
              </>
            ) : (
              <>
                {isRunning ? (
                  <button
                    type="button"
                    className="island-ctrl-btn"
                    onClick={() => {
                      const ts = Date.now();
                      setNow(ts);
                      onUpdatePomodoro(active.id, createPausePatch(active, ts));
                    }}
                  >
                    <Pause size={13} />
                    <span>Пауза</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="island-ctrl-btn"
                    style={{
                      color: focusColor,
                      borderColor: `${focusColor}55`,
                    }}
                    onClick={() => {
                      const ts = Date.now();
                      setNow(ts);
                      onUpdatePomodoro(active.id, createStartPatch(ts));
                    }}
                  >
                    <Play size={13} />
                    <span>
                      {active.status === 'paused' ? 'Далее' : 'Начать'}
                    </span>
                  </button>
                )}

                {(isRunning || active.status === 'paused') && (
                  <button
                    type="button"
                    className="island-ctrl-btn"
                    onClick={() => {
                      const ts = Date.now();
                      setNow(ts);
                      onUpdatePomodoro(
                        active.id,
                        createFinishFocusPatch(active, ts)
                      );
                    }}
                  >
                    <Check size={13} />
                    <span>Завершить</span>
                  </button>
                )}

                <button
                  type="button"
                  className="island-ctrl-btn break-btn"
                  onClick={() => {
                    const ts = Date.now();
                    setNow(ts);
                    onUpdatePomodoro(
                      active.id,
                      createStartBreakPatch(active, ts)
                    );
                  }}
                >
                  <Coffee size={13} />
                  <span>Отдых</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
