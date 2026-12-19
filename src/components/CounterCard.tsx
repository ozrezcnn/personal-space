import React from 'react';
import {
  BellRing,
  Droplets,
  Home,
  Image as ImageIcon,
  Minus,
  PictureInPicture2,
  Pin,
  Plus,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { CounterNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import { formatTimerClock, toLocalDateKey } from '../utils/relativeTime';

export type CounterPatch = Partial<
  Pick<
    CounterNode,
    | 'title'
    | 'icon'
    | 'accentColor'
    | 'coverImage'
    | 'step'
    | 'unit'
    | 'dailyGoal'
    | 'dailyCounts'
    | 'reminderEnabled'
    | 'reminderIntervalMinutes'
    | 'reminderIdleThresholdSeconds'
    | 'reminderRequireActivity'
    | 'reminderAccumulatedMs'
    | 'reminderAlarming'
    | 'reminderPausedByIdle'
    | 'soundEnabled'
    | 'soundId'
    | 'soundVolume'
  >
>;

interface CounterCardProps {
  counter: CounterNode;
  pathLabel?: string;
  onOpen: (id: string) => void;
  onUpdate: (id: string, patch: CounterPatch) => void;
  onEditCover: (counter: CounterNode) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onTogglePinToIsland?: (id: string) => void;
  onDelete: (id: string) => void;
}

export const CounterCard: React.FC<CounterCardProps> = ({
  counter,
  pathLabel,
  onOpen,
  onUpdate,
  onEditCover,
  onTogglePin,
  onTogglePinToHome,
  onTogglePinToIsland,
  onDelete,
}) => {
  const resolvedCover = useResolvedImage(counter.coverImage);
  const hasBg = Boolean(resolvedCover);
  const todayKey = toLocalDateKey(Date.now());
  const todayVal = counter.dailyCounts[todayKey] ?? 0;
  const activeColor = counter.accentColor || '#38bdf8';
  const step = Math.max(1, counter.step || 1);
  const unitSuffix = counter.unit ? ` ${counter.unit}` : '';
  const goalPct =
    counter.dailyGoal && counter.dailyGoal > 0
      ? Math.min(100, Math.round((todayVal / counter.dailyGoal) * 100))
      : null;

  const isAlarming = Boolean(counter.reminderAlarming);
  const remIntervalMs = Math.max(1, counter.reminderIntervalMinutes || 45) * 60_000;
  const remRemainingMs = Math.max(
    0,
    remIntervalMs - (counter.reminderAccumulatedMs || 0)
  );

  const adjust = (delta: number) => {
    const nextVal = Math.max(0, todayVal + delta);
    onUpdate(counter.id, {
      dailyCounts: {
        ...counter.dailyCounts,
        [todayKey]: nextVal,
      },
      ...(delta > 0 && counter.reminderEnabled
        ? {
            reminderAccumulatedMs: 0,
            reminderAlarming: false,
            reminderPausedByIdle: false,
          }
        : {}),
    });
  };

  return (
    <div
      className={`tracker-card pomo-card ${hasBg ? 'has-bg' : ''} ${
        isAlarming ? 'is-timer-alarming' : ''
      }`}
      onClick={() => onOpen(counter.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(counter.id);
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
            {counter.icon ? (
              <span className="note-card-emoji">{counter.icon}</span>
            ) : (
              <Droplets size={16} strokeWidth={1.9} />
            )}
          </div>
          <h3 className="note-card-title">{counter.title}</h3>

          <div
            className="note-card-actions"
            onClick={(e) => e.stopPropagation()}
          >
            {onTogglePinToIsland && (
              <button
                type="button"
                className={`note-action-btn ${
                  counter.pinnedToIsland ? 'pinned' : ''
                }`}
                title={
                  counter.pinnedToIsland
                    ? 'Убрать из Dynamic Island'
                    : 'Добавить в Dynamic Island'
                }
                onClick={() => onTogglePinToIsland(counter.id)}
              >
                <PictureInPicture2 size={13} />
              </button>
            )}
            {counter.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`note-action-btn ${
                  counter.pinnedToHome ? 'pinned' : ''
                }`}
                title={
                  counter.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(counter.id)}
              >
                <Home size={13} />
              </button>
            )}
            <button
              type="button"
              className={`note-action-btn ${counter.pinned ? 'pinned' : ''}`}
              title={counter.pinned ? 'Открепить' : 'Закрепить'}
              onClick={() => onTogglePin(counter.id)}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn"
              title="Фон виджета"
              onClick={() => onEditCover(counter)}
            >
              <ImageIcon size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn danger"
              title="Удалить счётчик"
              onClick={() => onDelete(counter.id)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="pomo-timer-block">
          {counter.reminderEnabled && (
            <div className="pomo-status-row" style={{ marginBottom: 6 }}>
              <span
                className={`pomo-status-pill ${
                  !counter.reminderPausedByIdle ? 'running' : ''
                }`}
                style={
                  isAlarming || !counter.reminderPausedByIdle
                    ? {
                        color: activeColor,
                        borderColor: `${activeColor}55`,
                        background: `${activeColor}18`,
                      }
                    : undefined
                }
              >
                {isAlarming ? (
                  <Volume2 size={11} style={{ marginRight: 4 }} />
                ) : (
                  <BellRing size={11} style={{ marginRight: 4 }} />
                )}
                {isAlarming
                  ? 'Пора!'
                  : counter.reminderPausedByIdle
                    ? 'Отошёл (пауза)'
                    : formatTimerClock(Math.ceil(remRemainingMs / 1000) * 1000)}
              </span>
            </div>
          )}

          <div className="pomo-clock-row">
            <span className="pomo-clock" style={{ color: activeColor }}>
              {todayVal}
              {unitSuffix}
            </span>
            {counter.dailyGoal ? (
              <span className="pomo-clock-sub">
                / {counter.dailyGoal}
                {unitSuffix} ({goalPct}%)
              </span>
            ) : (
              <span className="pomo-clock-sub">сегодня</span>
            )}
          </div>

          {goalPct !== null && (
            <div className="pomo-progress-bar">
              <div
                className="pomo-progress-fill"
                style={{
                  width: `${goalPct}%`,
                  backgroundColor: activeColor,
                }}
              />
            </div>
          )}
        </div>

        <div className="pomo-controls" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="pomo-ctrl-btn primary"
            style={{ color: activeColor, borderColor: `${activeColor}55` }}
            onClick={() => adjust(step)}
          >
            <Plus size={13} />
            <span>
              +{step}
              {unitSuffix}
            </span>
          </button>
          <button
            type="button"
            className="pomo-ctrl-btn"
            disabled={todayVal <= 0}
            onClick={() => adjust(-step)}
          >
            <Minus size={13} />
            <span>
              -{step}
              {unitSuffix}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
