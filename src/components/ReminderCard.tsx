import React from 'react';
import {
  BellRing,
  Check,
  Home,
  Image as ImageIcon,
  Pause,
  PictureInPicture2,
  Pin,
  Play,
  RotateCcw,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { ReminderNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import {
  createReminderConfirmPatch,
  createReminderResetPatch,
  getReminderMetrics,
  type ReminderPatch,
} from '../utils/reminderActions';

interface ReminderCardProps {
  reminder: ReminderNode;
  pathLabel?: string;
  onOpen: (id: string) => void;
  onUpdate: (id: string, patch: ReminderPatch) => void;
  onEditCover: (reminder: ReminderNode) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onTogglePinToIsland?: (id: string) => void;
  onDelete: (id: string) => void;
}

export const ReminderCard: React.FC<ReminderCardProps> = ({
  reminder,
  pathLabel,
  onOpen,
  onUpdate,
  onEditCover,
  onTogglePin,
  onTogglePinToHome,
  onTogglePinToIsland,
  onDelete,
}) => {
  const resolvedCover = useResolvedImage(reminder.coverImage);
  const hasBg = Boolean(resolvedCover);

  const { elapsedMs, progressPct, isAlarming, isIdlePaused, clockStr } =
    getReminderMetrics(reminder);

  const activeColor = reminder.accentColor || '#22d3ee';

  const statusLabel = isAlarming
    ? 'Пора!'
    : !reminder.enabled
      ? 'Выключено'
      : isIdlePaused
        ? 'Отошёл (пауза)'
        : reminder.requireActivity
          ? 'Активен за ПК'
          : 'Идёт отсчёт';

  return (
    <div
      className={`tracker-card pomo-card ${hasBg ? 'has-bg' : ''} ${
        isAlarming ? 'is-timer-alarming' : ''
      }`}
      onClick={() => onOpen(reminder.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(reminder.id);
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
            {reminder.icon ? (
              <span className="note-card-emoji">{reminder.icon}</span>
            ) : (
              <BellRing size={16} strokeWidth={1.9} />
            )}
          </div>
          <h3 className="note-card-title">{reminder.title}</h3>

          <div
            className="note-card-actions"
            onClick={(e) => e.stopPropagation()}
          >
            {onTogglePinToIsland && (
              <button
                type="button"
                className={`note-action-btn ${
                  reminder.pinnedToIsland ? 'pinned' : ''
                }`}
                title={
                  reminder.pinnedToIsland
                    ? 'Убрать из Dynamic Island'
                    : 'Добавить в Dynamic Island (миксин)'
                }
                onClick={() => onTogglePinToIsland(reminder.id)}
              >
                <PictureInPicture2 size={13} />
              </button>
            )}
            {reminder.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`note-action-btn ${
                  reminder.pinnedToHome ? 'pinned' : ''
                }`}
                title={
                  reminder.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(reminder.id)}
              >
                <Home size={13} />
              </button>
            )}
            <button
              type="button"
              className={`note-action-btn ${reminder.pinned ? 'pinned' : ''}`}
              title={reminder.pinned ? 'Открепить' : 'Закрепить'}
              onClick={() => onTogglePin(reminder.id)}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn"
              title="Фон виджета"
              onClick={() => onEditCover(reminder)}
            >
              <ImageIcon size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn danger"
              title="Удалить напоминание"
              onClick={() => onDelete(reminder.id)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="pomo-status-row">
          <span
            className={`pomo-status-pill ${
              reminder.enabled && !isIdlePaused ? 'running' : ''
            }`}
            style={
              isAlarming || (reminder.enabled && !isIdlePaused)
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
              Раз: <strong>{reminder.completedCount || 0}</strong>
            </span>
          </div>
        </div>

        <div className="pomo-timer-block">
          <div className="pomo-clock-row">
            <span className="pomo-clock" style={{ color: activeColor }}>
              {clockStr}
            </span>
            <span className="pomo-clock-sub">
              каждые {reminder.intervalMinutes} мин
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
          {isAlarming ? (
            <button
              type="button"
              className="pomo-ctrl-btn primary"
              style={{
                color: activeColor,
                borderColor: `${activeColor}66`,
              }}
              onClick={() =>
                onUpdate(reminder.id, createReminderConfirmPatch(reminder))
              }
            >
              <Check size={13} />
              <span>Сделано</span>
            </button>
          ) : (
            <button
              type="button"
              className={`pomo-ctrl-btn ${!reminder.enabled ? 'primary' : ''}`}
              style={
                !reminder.enabled
                  ? { color: activeColor, borderColor: `${activeColor}55` }
                  : undefined
              }
              onClick={() =>
                onUpdate(reminder.id, { enabled: !reminder.enabled })
              }
            >
              {reminder.enabled ? <Pause size={13} /> : <Play size={13} />}
              <span>{reminder.enabled ? 'Пауза' : 'Включить'}</span>
            </button>
          )}

          {elapsedMs > 0 && !isAlarming && (
            <button
              type="button"
              className="pomo-ctrl-btn"
              onClick={() => onUpdate(reminder.id, createReminderResetPatch())}
              title="Сбросить цикл"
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
