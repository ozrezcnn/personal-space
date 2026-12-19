import React, { useState } from 'react';
import {
  Droplets,
  Home,
  Image as ImageIcon,
  Minus,
  PictureInPicture2,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CounterNode } from '../types';
import type { CounterPatch } from './CounterCard';
import {
  POMODORO_SOUND_OPTIONS,
  getPomodoroSoundSettings,
  playPomodoroSound,
} from '../utils/pomodoroSound';
import { formatTimerClock, toLocalDateKey } from '../utils/relativeTime';

interface CounterModalProps {
  counter: CounterNode;
  onClose: () => void;
  onUpdate: (id: string, patch: CounterPatch) => void;
  onEditCover: (counter: CounterNode) => void;
  onTogglePinToHome?: (id: string) => void;
  onTogglePinToIsland?: (id: string) => void;
  onDelete: (id: string) => void;
}

const ACCENTS = ['#38bdf8', '#34d399', '#fbbf24', '#a78bfa', '#f472b6'];
const ICONS = ['💧', '☕', '💪', '💊', '🍎', '🔥', '📚', '✨'];

export const CounterModal: React.FC<CounterModalProps> = ({
  counter,
  onClose,
  onUpdate,
  onEditCover,
  onTogglePinToHome,
  onTogglePinToIsland,
  onDelete,
}) => {
  const [titleDraft, setTitleDraft] = useState(counter.title);
  const todayKey = toLocalDateKey(Date.now());
  const todayVal = counter.dailyCounts[todayKey] ?? 0;
  const activeColor = counter.accentColor || '#38bdf8';
  const step = Math.max(1, counter.step || 1);
  const unitSuffix = counter.unit ? ` ${counter.unit}` : '';
  const goalPct =
    counter.dailyGoal && counter.dailyGoal > 0
      ? Math.min(100, Math.round((todayVal / counter.dailyGoal) * 100))
      : null;

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== counter.title) {
      onUpdate(counter.id, { title: trimmed });
    } else {
      setTitleDraft(counter.title);
    }
  };

  const adjust = (delta: number) => {
    onUpdate(counter.id, {
      dailyCounts: {
        ...counter.dailyCounts,
        [todayKey]: Math.max(0, todayVal + delta),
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

  const fallbackSound = getPomodoroSoundSettings();
  const soundEnabled = counter.soundEnabled ?? fallbackSound.enabled;
  const soundId = counter.soundId ?? fallbackSound.soundId;
  const soundVolume = counter.soundVolume ?? fallbackSound.volume;
  const remIntervalMs =
    Math.max(1, counter.reminderIntervalMinutes || 45) * 60_000;
  const remRemainingMs = Math.max(
    0,
    remIntervalMs - (counter.reminderAccumulatedMs || 0)
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-card-wide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
            <span style={{ fontSize: 20, display: 'inline-flex', color: activeColor }}>
              {counter.icon || <Droplets size={20} />}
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
                className={`icon-ghost-btn ${counter.pinnedToIsland ? 'active' : ''}`}
                style={
                  counter.pinnedToIsland
                    ? { color: activeColor, background: `${activeColor}1f` }
                    : undefined
                }
                title={
                  counter.pinnedToIsland
                    ? 'Убрать из Dynamic Island'
                    : 'Добавить в Dynamic Island'
                }
                onClick={() => onTogglePinToIsland(counter.id)}
              >
                <PictureInPicture2 size={16} />
              </button>
            )}
            {counter.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`icon-ghost-btn ${counter.pinnedToHome ? 'active' : ''}`}
                style={
                  counter.pinnedToHome
                    ? { color: activeColor, background: `${activeColor}1f` }
                    : undefined
                }
                title={
                  counter.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(counter.id)}
              >
                <Home size={16} />
              </button>
            )}
            <button
              type="button"
              className="icon-ghost-btn"
              title="Фон виджета"
              onClick={() => onEditCover(counter)}
            >
              <ImageIcon size={16} />
            </button>
            <button
              type="button"
              className="icon-ghost-btn danger"
              title="Удалить"
              onClick={() => {
                onDelete(counter.id);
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
            {todayVal}
            {unitSuffix}
          </div>
          {counter.dailyGoal && (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 10 }}>
              Цель на день: {counter.dailyGoal}
              {unitSuffix} ({goalPct}%)
            </div>
          )}
          {goalPct !== null && (
            <div className="pomo-progress-bar" style={{ maxWidth: 360, margin: '0 auto 14px' }}>
              <div
                className="pomo-progress-fill"
                style={{ width: `${goalPct}%`, backgroundColor: activeColor }}
              />
            </div>
          )}

          <div className="pomo-controls" style={{ justifyContent: 'center' }}>
            <button
              type="button"
              className="pomo-ctrl-btn primary"
              style={{ color: activeColor, borderColor: `${activeColor}55` }}
              onClick={() => adjust(step)}
            >
              <Plus size={14} />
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
              <Minus size={14} />
              <span>
                -{step}
                {unitSuffix}
              </span>
            </button>
            {todayVal > 0 && (
              <button
                type="button"
                className="pomo-ctrl-btn"
                onClick={() => adjust(-todayVal)}
              >
                <RotateCcw size={14} />
                <span>Сбросить</span>
              </button>
            )}
          </div>
        </div>

        <div className="tracker-modal-add-box" style={{ marginBottom: 12 }}>
          <div className="field-label" style={{ marginBottom: 10 }}>
            <span>Иконка</span>
            <div className="tracker-icon-row">
              {ICONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className={`tracker-icon-btn ${
                    counter.icon === emoji ? 'selected' : ''
                  }`}
                  onClick={() => onUpdate(counter.id, { icon: emoji })}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="modal-two-col" style={{ marginBottom: 10 }}>
            <label className="field-label">
              <span>Шаг на +</span>
              <input
                type="number"
                min={1}
                className="text-input"
                value={counter.step}
                onChange={(e) =>
                  onUpdate(counter.id, {
                    step: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </label>

            <label className="field-label">
              <span>Единица</span>
              <input
                type="text"
                className="text-input"
                value={counter.unit}
                onChange={(e) => onUpdate(counter.id, { unit: e.target.value })}
              />
            </label>
          </div>

          <label className="field-label">
            <span>Цель на день (необяз.)</span>
            <input
              type="number"
              min={1}
              className="text-input"
              value={counter.dailyGoal ?? ''}
              onChange={(e) => {
                const n = Number(e.target.value);
                onUpdate(counter.id, { dailyGoal: n > 0 ? n : undefined });
              }}
              placeholder="Без цели"
            />
          </label>
        </div>

        <div className="tracker-modal-add-box pomo-sound-box" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: counter.reminderEnabled ? 10 : 0 }}>
            <label className="streak-checkbox-row" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={Boolean(counter.reminderEnabled)}
                onChange={(e) =>
                  onUpdate(counter.id, {
                    reminderEnabled: e.target.checked,
                    reminderIntervalMinutes: counter.reminderIntervalMinutes || 45,
                    reminderIdleThresholdSeconds:
                      counter.reminderIdleThresholdSeconds || 60,
                    reminderRequireActivity:
                      counter.reminderRequireActivity ?? true,
                    reminderAccumulatedMs: 0,
                    reminderAlarming: false,
                  })
                }
              />
              <span>Интервальное напоминание</span>
            </label>

            {counter.reminderEnabled && (
              <span style={{ fontSize: 12, color: activeColor, fontVariantNumeric: 'tabular-nums' }}>
                {counter.reminderAlarming
                  ? 'Пора!'
                  : counter.reminderPausedByIdle
                    ? 'Пауза (AFK)'
                    : formatTimerClock(Math.ceil(remRemainingMs / 1000) * 1000)}
              </span>
            )}
          </div>

          {counter.reminderEnabled && (
            <>
              <div className="modal-two-col" style={{ marginBottom: 10 }}>
                <label className="field-label">
                  <span>Интервал (мин)</span>
                  <input
                    type="number"
                    min={1}
                    max={480}
                    className="text-input"
                    value={counter.reminderIntervalMinutes || 45}
                    onChange={(e) =>
                      onUpdate(counter.id, {
                        reminderIntervalMinutes: Math.max(
                          1,
                          Number(e.target.value) || 1
                        ),
                      })
                    }
                  />
                </label>

                <label className="field-label">
                  <span>Пауза без ввода (сек)</span>
                  <input
                    type="number"
                    min={10}
                    max={600}
                    className="text-input"
                    value={counter.reminderIdleThresholdSeconds || 60}
                    disabled={counter.reminderRequireActivity === false}
                    onChange={(e) =>
                      onUpdate(counter.id, {
                        reminderIdleThresholdSeconds: Math.max(
                          10,
                          Number(e.target.value) || 60
                        ),
                      })
                    }
                  />
                </label>
              </div>

              <label className="streak-checkbox-row" style={{ marginBottom: 10 }}>
                <input
                  type="checkbox"
                  checked={counter.reminderRequireActivity !== false}
                  onChange={(e) =>
                    onUpdate(counter.id, {
                      reminderRequireActivity: e.target.checked,
                    })
                  }
                />
                <span>Считать время только при активности за ПК</span>
              </label>

              <div className="pomo-sound-header">
                <span className="pomo-sound-title">
                  {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                  <span>Звук</span>
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="pomo-ctrl-btn"
                    onClick={() =>
                      playPomodoroSound({
                        enabled: true,
                        soundId,
                        volume: soundVolume,
                      })
                    }
                  >
                    <Play size={12} />
                    <span>Тест</span>
                  </button>
                  <button
                    type="button"
                    className={`pomo-ctrl-btn ${soundEnabled ? 'is-on' : ''}`}
                    onClick={() =>
                      onUpdate(counter.id, { soundEnabled: !soundEnabled })
                    }
                  >
                    {soundEnabled ? 'Вкл' : 'Выкл'}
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
                  value={soundVolume}
                  disabled={!soundEnabled}
                  onChange={(e) =>
                    onUpdate(counter.id, { soundVolume: Number(e.target.value) })
                  }
                />
                <span className="pomo-volume-val">{soundVolume}%</span>
              </div>

              <div className="pomo-sound-pills">
                {POMODORO_SOUND_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`tracker-pill-btn pomo-sound-pill ${
                      soundId === opt.id ? 'active' : ''
                    }`}
                    onClick={() => {
                      onUpdate(counter.id, { soundId: opt.id });
                      playPomodoroSound({
                        enabled: true,
                        soundId: opt.id,
                        volume: soundVolume,
                      });
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="field-label">
          <span>Акцентный цвет</span>
          <div className="accent-dots-row">
            {ACCENTS.map((c) => (
              <button
                key={c}
                type="button"
                className={`accent-dot-btn ${
                  counter.accentColor === c ? 'selected' : ''
                }`}
                style={{ backgroundColor: c }}
                onClick={() => onUpdate(counter.id, { accentColor: c })}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
