import React, { useEffect, useState } from 'react';
import {
  Home,
  Hourglass,
  Image as ImageIcon,
  Pause,
  PictureInPicture2,
  Pin,
  Play,
  RotateCcw,
  Timer,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { TimerNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import {
  createTimerDismissAlarmPatch,
  createTimerPausePatch,
  createTimerResetPatch,
  createTimerStartPatch,
  getTimerMetrics,
  type TimerPatch,
} from '../utils/timerActions';
import { formatTimerClock } from '../utils/relativeTime';

interface TimerCardProps {
  timer: TimerNode;
  pathLabel?: string;
  onOpen: (id: string) => void;
  onUpdate: (id: string, patch: TimerPatch) => void;
  onEditCover: (timer: TimerNode) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onTogglePinToIsland?: (id: string) => void;
  onDelete: (id: string) => void;
}

export const TimerCard: React.FC<TimerCardProps> = ({
  timer,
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
  const resolvedCover = useResolvedImage(timer.coverImage);
  const hasBg = Boolean(resolvedCover);

  const {
    isRunning,
    isCountdown,
    targetMs,
    currentElapsedMs,
    progressPct,
    isAlarming,
    clockStr,
  } = getTimerMetrics(timer, now);

  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [isRunning]);

  const activeColor = timer.accentColor || '#38bdf8';

  const statusLabel = isAlarming
    ? 'Время вышло!'
    : isRunning
      ? isCountdown
        ? 'Отсчёт'
        : 'Идёт'
      : timer.status === 'paused'
        ? 'Пауза'
        : isCountdown
          ? 'Таймер'
          : 'Секундомер';

  return (
    <div
      className={`tracker-card pomo-card ${hasBg ? 'has-bg' : ''} ${
        isAlarming ? 'is-timer-alarming' : ''
      }`}
      onClick={() => onOpen(timer.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(timer.id);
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
            {timer.icon ? (
              <span className="note-card-emoji">{timer.icon}</span>
            ) : isCountdown ? (
              <Hourglass size={16} strokeWidth={1.9} />
            ) : (
              <Timer size={16} strokeWidth={1.9} />
            )}
          </div>
          <h3 className="note-card-title">{timer.title}</h3>

          <div
            className="note-card-actions"
            onClick={(e) => e.stopPropagation()}
          >
            {onTogglePinToIsland && (
              <button
                type="button"
                className={`note-action-btn ${
                  timer.pinnedToIsland ? 'pinned' : ''
                }`}
                title={
                  timer.pinnedToIsland
                    ? 'Убрать из Dynamic Island'
                    : 'Добавить в Dynamic Island (миксин)'
                }
                onClick={() => onTogglePinToIsland(timer.id)}
              >
                <PictureInPicture2 size={13} />
              </button>
            )}
            {timer.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`note-action-btn ${
                  timer.pinnedToHome ? 'pinned' : ''
                }`}
                title={
                  timer.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(timer.id)}
              >
                <Home size={13} />
              </button>
            )}
            <button
              type="button"
              className={`note-action-btn ${timer.pinned ? 'pinned' : ''}`}
              title={timer.pinned ? 'Открепить' : 'Закрепить'}
              onClick={() => onTogglePin(timer.id)}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn"
              title="Фон виджета"
              onClick={() => onEditCover(timer)}
            >
              <ImageIcon size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn danger"
              title="Удалить таймер"
              onClick={() => onDelete(timer.id)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="pomo-status-row">
          <span
            className={`pomo-status-pill ${isRunning ? 'running' : ''}`}
            style={
              isRunning || isAlarming
                ? {
                    color: activeColor,
                    borderColor: `${activeColor}55`,
                    background: `${activeColor}18`,
                  }
                : undefined
            }
          >
            {isAlarming && <Volume2 size={11} style={{ marginRight: 4 }} />}
            {statusLabel}
          </span>

          <div className="pomo-totals-wrap">
            <span className="pomo-total-badge">
              {isCountdown
                ? `Цель: ${formatTimerClock(targetMs)}`
                : 'Секундомер'}
            </span>
          </div>
        </div>

        <div className="pomo-timer-block">
          <div className="pomo-clock-row">
            <span className="pomo-clock" style={{ color: activeColor }}>
              {clockStr}
            </span>
            {isCountdown && (
              <span className="pomo-clock-sub">
                {progressPct}%
              </span>
            )}
          </div>

          {isCountdown && (
            <div className="pomo-progress-bar">
              <div
                className="pomo-progress-fill"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: activeColor,
                }}
              />
            </div>
          )}
        </div>

        <div className="pomo-controls" onClick={(e) => e.stopPropagation()}>
          {isAlarming ? (
            <button
              type="button"
              className="pomo-ctrl-btn primary"
              style={{
                color: activeColor,
                borderColor: `${activeColor}66`,
              }}
              onClick={() => onUpdate(timer.id, createTimerDismissAlarmPatch())}
            >
              <Volume2 size={13} />
              <span>ОК</span>
            </button>
          ) : isRunning ? (
            <button
              type="button"
              className="pomo-ctrl-btn"
              onClick={() => {
                const ts = Date.now();
                setNow(ts);
                onUpdate(timer.id, createTimerPausePatch(timer, ts));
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
                color: activeColor,
                borderColor: `${activeColor}55`,
              }}
              onClick={() => {
                const ts = Date.now();
                setNow(ts);
                onUpdate(timer.id, createTimerStartPatch(ts));
              }}
            >
              <Play size={13} />
              <span>{timer.status === 'paused' ? 'Далее' : 'Старт'}</span>
            </button>
          )}

          {(currentElapsedMs > 0 || timer.status === 'paused') && (
            <button
              type="button"
              className="pomo-ctrl-btn"
              onClick={() => {
                setNow(Date.now());
                onUpdate(timer.id, createTimerResetPatch());
              }}
              title="Сбросить"
            >
              <RotateCcw size={13} />
              <span>Сброс</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
