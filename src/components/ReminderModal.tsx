import React, { useState } from 'react';
import {
  BellRing,
  Check,
  Home,
  Image as ImageIcon,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ReminderNode } from '../types';
import {
  POMODORO_SOUND_OPTIONS,
  playPomodoroSound,
} from '../utils/pomodoroSound';
import {
  createReminderConfirmPatch,
  createReminderResetPatch,
  getReminderMetrics,
  getReminderSoundConfig,
  type ReminderPatch,
} from '../utils/reminderActions';

interface ReminderModalProps {
  reminder: ReminderNode;
  onClose: () => void;
  onUpdate: (id: string, patch: ReminderPatch) => void;
  onEditCover: (reminder: ReminderNode) => void;
  onTogglePinToHome?: (id: string) => void;
  onTogglePinToIsland?: (id: string) => void;
  onDelete: (id: string) => void;
}

const ACCENTS = ['#22d3ee', '#34d399', '#fbbf24', '#a78bfa', '#f472b6'];

export const ReminderModal: React.FC<ReminderModalProps> = ({
  reminder,
  onClose,
  onUpdate,
  onEditCover,
  onTogglePinToHome,
  onTogglePinToIsland,
  onDelete,
}) => {
  const [titleDraft, setTitleDraft] = useState(reminder.title);
  const { progressPct, isAlarming, isIdlePaused, clockStr } =
    getReminderMetrics(reminder);
  const activeColor = reminder.accentColor || '#22d3ee';
  const soundCfg = getReminderSoundConfig(reminder);

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== reminder.title) {
      onUpdate(reminder.id, { title: trimmed });
    } else {
      setTitleDraft(reminder.title);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-card-wide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
            <span style={{ fontSize: 20, display: 'inline-flex', color: activeColor }}>
              {reminder.icon || <BellRing size={20} />}
            </span>
            <input
              type="text"
              className="text-input"
              style={{ fontWeight: 650, fontSize: 16, maxWidth: 280 }}
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {onTogglePinToIsland && (
              <button
                type="button"
                className={`icon-ghost-btn ${reminder.pinnedToIsland ? 'active' : ''}`}
                style={
                  reminder.pinnedToIsland
                    ? { color: activeColor, background: `${activeColor}1f` }
                    : undefined
                }
                title={
                  reminder.pinnedToIsland
                    ? 'Убрать из Dynamic Island'
                    : 'Добавить в Dynamic Island'
                }
                onClick={() => onTogglePinToIsland(reminder.id)}
              >
                <PictureInPicture2 size={16} />
              </button>
            )}
            {reminder.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`icon-ghost-btn ${reminder.pinnedToHome ? 'active' : ''}`}
                style={
                  reminder.pinnedToHome
                    ? { color: activeColor, background: `${activeColor}1f` }
                    : undefined
                }
                title={
                  reminder.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(reminder.id)}
              >
                <Home size={16} />
              </button>
            )}
            <button
              type="button"
              className="icon-ghost-btn"
              title="Фон виджета"
              onClick={() => onEditCover(reminder)}
            >
              <ImageIcon size={16} />
            </button>
            <button
              type="button"
              className="icon-ghost-btn danger"
              title="Удалить"
              onClick={() => {
                onDelete(reminder.id);
                onClose();
              }}
            >
              <Trash2 size={16} />
            </button>
            <button type="button" className="icon-ghost-btn" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="pomo-modal-hero">
          <div className="pomo-modal-clock" style={{ color: activeColor }}>
            {clockStr}
          </div>

          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 10 }}>
            {isAlarming
              ? 'Время вышло! Подтвердите выполнение'
              : !reminder.enabled
                ? 'Напоминание на паузе'
                : isIdlePaused
                  ? 'Пауза: нет активности за ПК'
                  : reminder.requireActivity
                    ? 'Идёт отсчёт (вы за ПК)'
                    : 'Идёт отсчёт'}
            {' · '}Выполнено раз: <strong>{reminder.completedCount || 0}</strong>
          </div>

          <div className="pomo-progress-bar" style={{ maxWidth: 360, margin: '0 auto 14px' }}>
            <div
              className="pomo-progress-fill"
              style={{ width: `${progressPct}%`, backgroundColor: activeColor }}
            />
          </div>

          <div className="pomo-controls" style={{ justifyContent: 'center' }}>
            {isAlarming ? (
              <button
                type="button"
                className="pomo-ctrl-btn primary"
                style={{ color: activeColor, borderColor: `${activeColor}66` }}
                onClick={() =>
                  onUpdate(reminder.id, createReminderConfirmPatch(reminder))
                }
              >
                <Check size={14} />
                <span>Сделано (начать новый цикл)</span>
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
                {reminder.enabled ? <Pause size={14} /> : <Play size={14} />}
                <span>{reminder.enabled ? 'Пауза' : 'Включить'}</span>
              </button>
            )}

            <button
              type="button"
              className="pomo-ctrl-btn"
              onClick={() => onUpdate(reminder.id, createReminderResetPatch())}
            >
              <RotateCcw size={14} />
              <span>Сбросить цикл</span>
            </button>
          </div>
        </div>

        <div className="tracker-modal-add-box" style={{ marginBottom: 12 }}>
          <div className="modal-two-col" style={{ marginBottom: 10 }}>
            <label className="field-label">
              <span>Интервал (мин)</span>
              <input
                type="number"
                min={1}
                max={480}
                className="text-input"
                value={reminder.intervalMinutes}
                onChange={(e) =>
                  onUpdate(reminder.id, {
                    intervalMinutes: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </label>

            <label className="field-label">
              <span>Порог простоя (сек)</span>
              <input
                type="number"
                min={10}
                max={600}
                className="text-input"
                value={reminder.idleThresholdSeconds}
                disabled={!reminder.requireActivity}
                onChange={(e) =>
                  onUpdate(reminder.id, {
                    idleThresholdSeconds: Math.max(10, Number(e.target.value) || 60),
                  })
                }
              />
            </label>
          </div>

          <label className="streak-checkbox-row">
            <input
              type="checkbox"
              checked={reminder.requireActivity}
              onChange={(e) =>
                onUpdate(reminder.id, { requireActivity: e.target.checked })
              }
            />
            <span>Считать время только при активности за ПК (мышь/клавиатура)</span>
          </label>
        </div>

        <div className="tracker-modal-add-box pomo-sound-box">
          <div className="pomo-sound-header">
            <span className="pomo-sound-title">
              {soundCfg.enabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              <span>Звук напоминания</span>
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="pomo-ctrl-btn"
                onClick={() =>
                  playPomodoroSound({ ...soundCfg, enabled: true })
                }
              >
                <Play size={12} />
                <span>Тест</span>
              </button>
              <button
                type="button"
                className={`pomo-ctrl-btn ${soundCfg.enabled ? 'is-on' : ''}`}
                onClick={() =>
                  onUpdate(reminder.id, { soundEnabled: !soundCfg.enabled })
                }
              >
                {soundCfg.enabled ? 'Вкл' : 'Выкл'}
              </button>
            </div>
          </div>

          <div className="pomo-volume-row">
            <span className="pomo-volume-label">Громкость</span>
            <input
              type="range"
              min={0}
              max={100}
              className="pomo-volume-slider"
              value={soundCfg.volume}
              disabled={!soundCfg.enabled}
              onChange={(e) =>
                onUpdate(reminder.id, { soundVolume: Number(e.target.value) })
              }
            />
            <span className="pomo-volume-val">{soundCfg.volume}%</span>
          </div>

          <div className="pomo-sound-pills">
            {POMODORO_SOUND_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`tracker-pill-btn pomo-sound-pill ${
                  soundCfg.soundId === opt.id ? 'active' : ''
                }`}
                onClick={() => {
                  onUpdate(reminder.id, { soundId: opt.id });
                  playPomodoroSound({
                    ...soundCfg,
                    soundId: opt.id,
                    enabled: true,
                  });
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-label" style={{ marginTop: 12 }}>
          <span>Акцентный цвет</span>
          <div className="accent-dots-row">
            {ACCENTS.map((c) => (
              <button
                key={c}
                type="button"
                className={`accent-dot-btn ${
                  reminder.accentColor === c ? 'selected' : ''
                }`}
                style={{ backgroundColor: c }}
                onClick={() => onUpdate(reminder.id, { accentColor: c })}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
