import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Coffee,
  Home,
  Image as ImageIcon,
  Pause,
  Pin,
  Play,
  Timer,
  Trash2,
} from 'lucide-react';
import type { PomodoroNode, PomodoroSession } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import {
  getPomodoroSoundSettings,
  playPomodoroSound,
} from '../utils/pomodoroSound';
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
  onUpdate: (
    id: string,
    patch: Partial<
      Pick<
        PomodoroNode,
        | 'mode'
        | 'status'
        | 'accumulatedMs'
        | 'runStartedAt'
        | 'totalFocusMs'
        | 'history'
      >
    >
  ) => void;
  onEditCover: (pomodoro: PomodoroNode) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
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
  onDelete,
}) => {
  const [now, setNow] = useState(() => Date.now());
  const focusNotifiedRef = useRef(false);
  const resolvedCover = useResolvedImage(pomodoro.coverImage);
  const hasBg = Boolean(resolvedCover);

  const isRunning = pomodoro.status === 'running';
  const isBreak = pomodoro.mode === 'break';
  const focusTargetMs = Math.max(1, pomodoro.focusMinutes) * 60_000;
  const breakTargetMs = Math.max(1, pomodoro.breakMinutes) * 60_000;

  useEffect(() => {
    if (!isRunning) {
      if (pomodoro.status === 'idle') {
        focusNotifiedRef.current = false;
      }
      return;
    }
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (pomodoro.runStartedAt) {
        const elapsed =
          pomodoro.accumulatedMs + Math.max(0, t - pomodoro.runStartedAt);
        if (isBreak && elapsed >= breakTargetMs) {
          playPomodoroSound();
          const session: PomodoroSession = {
            id: `pomo-${t.toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            kind: 'break',
            startedAt: t - elapsed,
            endedAt: t,
            durationMs: breakTargetMs,
          };
          onUpdate(pomodoro.id, {
            mode: 'focus',
            status: 'idle',
            accumulatedMs: 0,
            runStartedAt: undefined,
            history: [session, ...pomodoro.history],
          });
        } else if (
          !isBreak &&
          !focusNotifiedRef.current &&
          elapsed >= focusTargetMs
        ) {
          focusNotifiedRef.current = true;
          const soundCfg = getPomodoroSoundSettings();
          if (soundCfg.playOnFocusTarget) {
            playPomodoroSound();
          }
        }
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [
    breakTargetMs,
    focusTargetMs,
    isBreak,
    isRunning,
    onUpdate,
    pomodoro.accumulatedMs,
    pomodoro.history,
    pomodoro.id,
    pomodoro.runStartedAt,
    pomodoro.status,
  ]);

  const liveRunMs =
    isRunning && pomodoro.runStartedAt
      ? Math.max(0, now - pomodoro.runStartedAt)
      : 0;
  const currentElapsedMs = pomodoro.accumulatedMs + liveRunMs;
  const remainingBreakMs = Math.max(0, breakTargetMs - currentElapsedMs);

  const liveTotalFocusMs =
    pomodoro.totalFocusMs + (!isBreak ? currentElapsedMs : 0);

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

  const buildCommitFocusPatch = (ts: number) => {
    const elapsed =
      pomodoro.accumulatedMs +
      (isRunning && pomodoro.runStartedAt
        ? Math.max(0, ts - pomodoro.runStartedAt)
        : 0);
    if (pomodoro.mode !== 'focus' || elapsed < 1000) {
      return {
        totalFocusMs: pomodoro.totalFocusMs,
        history: pomodoro.history,
      };
    }
    const session: PomodoroSession = {
      id: `pomo-${ts.toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      kind: 'focus',
      startedAt: ts - elapsed,
      endedAt: ts,
      durationMs: elapsed,
    };
    return {
      totalFocusMs: pomodoro.totalFocusMs + elapsed,
      history: [session, ...pomodoro.history],
    };
  };

  const handleStartOrResume = () => {
    const ts = Date.now();
    setNow(ts);
    onUpdate(pomodoro.id, {
      status: 'running',
      runStartedAt: ts,
    });
  };

  const handlePause = () => {
    const ts = Date.now();
    setNow(ts);
    const elapsed =
      pomodoro.accumulatedMs +
      (pomodoro.runStartedAt ? Math.max(0, ts - pomodoro.runStartedAt) : 0);
    onUpdate(pomodoro.id, {
      status: 'paused',
      accumulatedMs: elapsed,
      runStartedAt: undefined,
    });
  };

  const handleFinishFocus = () => {
    const ts = Date.now();
    setNow(ts);
    const committed = buildCommitFocusPatch(ts);
    onUpdate(pomodoro.id, {
      mode: 'focus',
      status: 'idle',
      accumulatedMs: 0,
      runStartedAt: undefined,
      ...committed,
    });
  };

  const handleStartBreak = () => {
    const ts = Date.now();
    setNow(ts);
    const committed = buildCommitFocusPatch(ts);
    onUpdate(pomodoro.id, {
      mode: 'break',
      status: 'running',
      accumulatedMs: 0,
      runStartedAt: ts,
      ...committed,
    });
  };

  const handleEndBreakToWork = () => {
    const ts = Date.now();
    setNow(ts);
    onUpdate(pomodoro.id, {
      mode: 'focus',
      status: 'idle',
      accumulatedMs: 0,
      runStartedAt: undefined,
    });
  };

  const statusLabel = isBreak
    ? isRunning
      ? 'Перерыв'
      : 'Пауза (отдых)'
    : isRunning
      ? 'В работе'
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
                  : undefined
            }
          >
            {statusLabel}
          </span>

          <div className="pomo-totals-wrap">
            <span className="pomo-total-badge" title="Время работы за сегодня">
              Сегодня: <strong>{formatTotalWorkCompact(liveTodayFocusMs)}</strong>
            </span>
            <span className="pomo-total-badge" title="Общее время работы за всё время">
              Всего: <strong>{formatTotalWorkCompact(liveTotalFocusMs)}</strong>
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

        <div
          className="pomo-controls"
          onClick={(e) => e.stopPropagation()}
        >
          {isBreak ? (
            <>
              {isRunning ? (
                <button
                  type="button"
                  className="pomo-ctrl-btn"
                  onClick={handlePause}
                >
                  <Pause size={13} />
                  <span>Пауза</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="pomo-ctrl-btn primary"
                  style={{ color: BREAK_ORANGE, borderColor: 'rgba(251, 146, 60, 0.45)' }}
                  onClick={handleStartOrResume}
                >
                  <Play size={13} />
                  <span>Продолжить</span>
                </button>
              )}
              <button
                type="button"
                className="pomo-ctrl-btn"
                onClick={handleEndBreakToWork}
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
                  onClick={handlePause}
                >
                  <Pause size={13} />
                  <span>Пауза</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="pomo-ctrl-btn primary"
                  style={{ color: focusColor, borderColor: `${focusColor}55` }}
                  onClick={handleStartOrResume}
                >
                  <Play size={13} />
                  <span>{pomodoro.status === 'paused' ? 'Далее' : 'Начать'}</span>
                </button>
              )}

              {(isRunning || pomodoro.status === 'paused') && (
                <button
                  type="button"
                  className="pomo-ctrl-btn"
                  onClick={handleFinishFocus}
                  title="Завершить работу и сохранить время"
                >
                  <Check size={13} />
                  <span>Завершить</span>
                </button>
              )}

              <button
                type="button"
                className="pomo-ctrl-btn break-btn"
                onClick={handleStartBreak}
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
