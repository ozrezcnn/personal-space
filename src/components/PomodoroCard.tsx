import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Coffee,
  Home,
  Image as ImageIcon,
  Pause,
  PictureInPicture2,
  Pin,
  Play,
  Timer,
  Trash2,
} from 'lucide-react';
import type { PomodoroNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';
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

interface PomodoroCardProps {
  pomodoro: PomodoroNode;
  pathLabel?: string;
  onOpen: (id: string) => void;
  onUpdate: (id: string, patch: PomodoroPatch) => void;
  onEditCover: (pomodoro: PomodoroNode) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onTogglePinToIsland?: (id: string) => void;
  onDelete: (id: string) => void;
}

export const PomodoroCard: React.FC<PomodoroCardProps> = ({
  pomodoro,
  pathLabel,
  onOpen,
  onUpdate,
  onEditCover,
  onTogglePin,
  onTogglePinToHome,
  onTogglePinToIsland,
  onDelete,
}) => {
  const [now, setNow] = useState(() => Date.now());
  const focusNotifiedIdsRef = useRef<Set<string>>(new Set());
  const resolvedCover = useResolvedImage(pomodoro.coverImage);
  const hasBg = Boolean(resolvedCover);

  const {
    isRunning,
    isBreak,
    focusTargetMs,
    breakTargetMs,
    currentElapsedMs,
    remainingBreakMs,
    liveTotalFocusMs,
  } = getPomodoroMetrics(pomodoro, now);

  useEffect(() => {
    if (!isRunning) {
      if (pomodoro.status === 'idle') {
        focusNotifiedIdsRef.current.delete(pomodoro.id);
      }
      return;
    }
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      checkPomodoroTickCompletion(
        pomodoro,
        t,
        focusNotifiedIdsRef.current,
        onUpdate
      );
    }, 500);
    return () => window.clearInterval(id);
  }, [isRunning, onUpdate, pomodoro]);

  const todayKey = toLocalDateKey(now);
  const todayCompletedFocusMs = pomodoro.history
    .filter((s) => s.kind === 'focus' && toLocalDateKey(s.endedAt) === todayKey)
    .reduce((sum, s) => sum + s.durationMs, 0);
  const liveTodayFocusMs =
    todayCompletedFocusMs + (!isBreak ? currentElapsedMs : 0);

  const focusColor = pomodoro.accentColor || 'var(--accent)';
  const activeColor = isBreak ? BREAK_ORANGE : focusColor;

  const progressPct = isBreak
    ? Math.min(100, Math.round((remainingBreakMs / breakTargetMs) * 100))
    : Math.min(100, Math.round((currentElapsedMs / focusTargetMs) * 100));

  const isWaitingFocus =
    !isBreak && pomodoro.status === 'paused' && Boolean(pomodoro.waitingForFocus);

  const statusLabel = isBreak
    ? isRunning
      ? 'Перерыв'
      : 'Пауза (отдых)'
    : isRunning
      ? 'В работе'
      : isWaitingFocus
        ? 'Ждёт фокус'
        : pomodoro.status === 'paused'
          ? 'Пауза'
          : 'Готов';

  return (
    <div
      className={`tracker-card pomo-card ${hasBg ? 'has-bg' : ''} ${
        isBreak ? 'is-break' : ''
      }`}
      onClick={() => onOpen(pomodoro.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(pomodoro.id);
        }
      }}
    >
      {resolvedCover && (
        <>
          <img
            src={resolvedCover}
            alt=""
            className="note-card-bg-img"
            aria-hidden="true"
          />
          <div className="note-card-bg-scrim" aria-hidden="true" />
        </>
      )}

      <div className="note-card-inner">
        {pathLabel && <div className="note-card-category">{pathLabel}</div>}

        <div className="note-card-header">
          <div className="note-card-icon" style={{ color: activeColor }}>
            {pomodoro.icon ? (
              <span className="note-card-emoji">{pomodoro.icon}</span>
            ) : (
              <Timer size={16} strokeWidth={1.9} />
            )}
          </div>
          <h3 className="note-card-title">{pomodoro.title}</h3>

          <div
            className="note-card-actions"
            onClick={(e) => e.stopPropagation()}
          >
            {onTogglePinToIsland && (
              <button
                type="button"
                className={`note-action-btn ${
                  pomodoro.pinnedToIsland ? 'pinned' : ''
                }`}
                title={
                  pomodoro.pinnedToIsland
                    ? 'Убрать из Dynamic Island'
                    : 'Добавить в Dynamic Island'
                }
                onClick={() => onTogglePinToIsland(pomodoro.id)}
              >
                <PictureInPicture2 size={13} />
              </button>
            )}
            {pomodoro.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`note-action-btn ${
                  pomodoro.pinnedToHome ? 'pinned' : ''
                }`}
                title={
                  pomodoro.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(pomodoro.id)}
              >
                <Home size={13} />
              </button>
            )}
            <button
              type="button"
              className={`note-action-btn ${pomodoro.pinned ? 'pinned' : ''}`}
              title={pomodoro.pinned ? 'Открепить' : 'Закрепить'}
              onClick={() => onTogglePin(pomodoro.id)}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn"
              title="Фон виджета"
              onClick={() => onEditCover(pomodoro)}
            >
              <ImageIcon size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn danger"
              title="Удалить таймер"
              onClick={() => onDelete(pomodoro.id)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="pomo-status-row">
          <span
            className={`pomo-status-pill ${isBreak ? 'break' : ''} ${
              isRunning ? 'running' : ''
            }`}
            style={
              isBreak
                ? {
                    color: BREAK_ORANGE,
                    borderColor: 'rgba(251, 146, 60, 0.4)',
                    background: 'rgba(251, 146, 60, 0.12)',
                  }
                : isRunning
                  ? {
                      color: focusColor,
                      borderColor: `${focusColor}55`,
                      background: `${focusColor}18`,
                    }
                  : isWaitingFocus
                    ? {
                        color: '#60a5fa',
                        borderColor: 'rgba(96, 165, 250, 0.45)',
                        background: 'rgba(96, 165, 250, 0.12)',
                      }
                    : undefined
            }
          >
            {statusLabel}
          </span>

          <div className="pomo-totals-wrap">
            <span className="pomo-total-badge" title="Время работы за сегодня">
              Сегодня:{' '}
              <strong>{formatTotalWorkCompact(liveTodayFocusMs)}</strong>
            </span>
            <span
              className="pomo-total-badge"
              title="Общее время работы за всё время"
            >
              Всего:{' '}
              <strong>{formatTotalWorkCompact(liveTotalFocusMs)}</strong>
            </span>
          </div>
        </div>

        <div className="pomo-timer-block">
          <div className="pomo-clock-row">
            <span
              className={`pomo-clock ${isBreak ? 'is-break' : ''}`}
              style={{ color: isBreak ? BREAK_ORANGE : focusColor }}
            >
              {isBreak
                ? formatTimerClock(remainingBreakMs)
                : formatTimerClock(currentElapsedMs)}
            </span>
            <span className="pomo-clock-sub">
              {isBreak
                ? `отдых ${pomodoro.breakMinutes} мин`
                : `цель ${pomodoro.focusMinutes} мин`}
            </span>
          </div>

          <div className="pomo-progress-bar">
            <div
              className="pomo-progress-fill"
              style={{
                width: `${progressPct}%`,
                backgroundColor: activeColor,
              }}
            />
          </div>
        </div>

        <div className="pomo-controls" onClick={(e) => e.stopPropagation()}>
          {isBreak ? (
            <>
              {isRunning ? (
                <button
                  type="button"
                  className="pomo-ctrl-btn"
                  onClick={() => {
                    const ts = Date.now();
                    setNow(ts);
                    onUpdate(pomodoro.id, createPausePatch(pomodoro, ts));
                  }}
                >
                  <Pause size={13} />
                  <span>Пауза</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="pomo-ctrl-btn primary"
                  style={{
                    color: BREAK_ORANGE,
                    borderColor: 'rgba(251, 146, 60, 0.45)',
                  }}
                  onClick={() => {
                    const ts = Date.now();
                    setNow(ts);
                    onUpdate(pomodoro.id, createStartPatch(ts));
                  }}
                >
                  <Play size={13} />
                  <span>Продолжить</span>
                </button>
              )}
              <button
                type="button"
                className="pomo-ctrl-btn"
                onClick={() => {
                  const ts = Date.now();
                  setNow(ts);
                  onUpdate(pomodoro.id, createEndBreakPatch());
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
                  className="pomo-ctrl-btn"
                  onClick={() => {
                    const ts = Date.now();
                    setNow(ts);
                    onUpdate(pomodoro.id, createPausePatch(pomodoro, ts));
                  }}
                >
                  <Pause size={13} />
                  <span>Пауза</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="pomo-ctrl-btn primary"
                  style={{ color: focusColor, borderColor: `${focusColor}55` }}
                  onClick={() => {
                    const ts = Date.now();
                    setNow(ts);
                    onUpdate(pomodoro.id, createStartPatch(ts));
                  }}
                >
                  <Play size={13} />
                  <span>
                    {pomodoro.status === 'paused' ? 'Далее' : 'Начать'}
                  </span>
                </button>
              )}

              {(isRunning || pomodoro.status === 'paused') && (
                <button
                  type="button"
                  className="pomo-ctrl-btn"
                  onClick={() => {
                    const ts = Date.now();
                    setNow(ts);
                    onUpdate(pomodoro.id, createFinishFocusPatch(pomodoro, ts));
                  }}
                  title="Завершить работу и сохранить время"
                >
                  <Check size={13} />
                  <span>Завершить</span>
                </button>
              )}

              <button
                type="button"
                className="pomo-ctrl-btn break-btn"
                onClick={() => {
                  const ts = Date.now();
                  setNow(ts);
                  onUpdate(pomodoro.id, createStartBreakPatch(pomodoro, ts));
                }}
                title="Сохранить работу и уйти на перерыв"
              >
                <Coffee size={13} />
                <span>Отдых</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
