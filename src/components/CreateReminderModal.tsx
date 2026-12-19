import React, { useState } from 'react';
import { Play, Volume2, VolumeX, X } from 'lucide-react';
import type { TimerSoundId } from '../types';
import {
  POMODORO_SOUND_OPTIONS,
  getPomodoroSoundSettings,
  playPomodoroSound,
} from '../utils/pomodoroSound';

interface CreateReminderModalProps {
  onClose: () => void;
  onCreate: (data: {
    title: string;
    icon?: string;
    accentColor: string;
    intervalMinutes: number;
    idleThresholdSeconds: number;
    requireActivity: boolean;
    soundEnabled: boolean;
    soundId: TimerSoundId;
    soundVolume: number;
  }) => void;
}

const ACCENTS = ['#22d3ee', '#34d399', '#fbbf24', '#a78bfa', '#f472b6'];
const ICONS = ['💧', '🧘', '👀', '🚶', '☕', '🔔', '🌿', '⚡'];
const PRESETS = [
  {
    label: '💧 Вода · 45м',
    title: 'Выпить воды',
    icon: '💧',
    minutes: 45,
    accent: '#22d3ee',
  },
  {
    label: '🧘 Осанка · 30м',
    title: 'Проверить осанку',
    icon: '🧘',
    minutes: 30,
    accent: '#a78bfa',
  },
  {
    label: '👀 Глаза · 20м',
    title: 'Отдых для глаз',
    icon: '👀',
    minutes: 20,
    accent: '#34d399',
  },
  {
    label: '🚶 Перерыв · 60м',
    title: 'Встать и размяться',
    icon: '🚶',
    minutes: 60,
    accent: '#fbbf24',
  },
];

export const CreateReminderModal: React.FC<CreateReminderModalProps> = ({
  onClose,
  onCreate,
}) => {
  const defaultSound = getPomodoroSoundSettings();
  const [title, setTitle] = useState('Выпить воды');
  const [icon, setIcon] = useState('💧');
  const [accentColor, setAccentColor] = useState(ACCENTS[0]);
  const [intervalMinutes, setIntervalMinutes] = useState(45);
  const [idleThresholdSeconds, setIdleThresholdSeconds] = useState(60);
  const [requireActivity, setRequireActivity] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(defaultSound.enabled);
  const [soundId, setSoundId] = useState<TimerSoundId>(defaultSound.soundId);
  const [soundVolume, setSoundVolume] = useState(defaultSound.volume);

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setTitle(p.title);
    setIcon(p.icon);
    setIntervalMinutes(p.minutes);
    setAccentColor(p.accent);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreate({
      title: title.trim(),
      icon,
      accentColor,
      intervalMinutes: Math.max(1, intervalMinutes || 45),
      idleThresholdSeconds: Math.max(10, idleThresholdSeconds || 60),
      requireActivity,
      soundEnabled,
      soundId,
      soundVolume,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Интервальное напоминание</h2>
          <button type="button" className="icon-ghost-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="field-label">
            <span>Быстрые шаблоны</span>
            <div className="deadline-presets-row">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className="deadline-preset-chip"
                  onClick={() => applyPreset(p)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <label className="field-label">
            <span>Название</span>
            <input
              type="text"
              className="text-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Выпить воды, Осанка"
              autoFocus
            />
          </label>

          <div className="field-label">
            <span>Иконка</span>
            <div className="tracker-icon-row">
              {ICONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className={`tracker-icon-btn ${icon === emoji ? 'selected' : ''}`}
                  onClick={() => setIcon(emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="modal-two-col">
            <label className="field-label">
              <span>Интервал (мин)</span>
              <input
                type="number"
                min={1}
                max={480}
                className="text-input"
                value={intervalMinutes}
                onChange={(e) =>
                  setIntervalMinutes(Math.max(1, Number(e.target.value) || 1))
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
                value={idleThresholdSeconds}
                disabled={!requireActivity}
                onChange={(e) =>
                  setIdleThresholdSeconds(
                    Math.max(10, Number(e.target.value) || 60)
                  )
                }
              />
            </label>
          </div>

          <label className="streak-checkbox-row">
            <input
              type="checkbox"
              checked={requireActivity}
              onChange={(e) => setRequireActivity(e.target.checked)}
            />
            <span>Считать время только при активности за ПК (мышь/клавиатура)</span>
          </label>

          <div className="tracker-modal-add-box pomo-sound-box">
            <div className="pomo-sound-header">
              <span className="pomo-sound-title">
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>Звук напоминания</span>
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
                  onClick={() => setSoundEnabled((v) => !v)}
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
                onChange={(e) => setSoundVolume(Number(e.target.value))}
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
                    setSoundId(opt.id);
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
          </div>

          <div className="field-label">
            <span>Акцентный цвет</span>
            <div className="accent-dots-row">
              {ACCENTS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`accent-dot-btn ${accentColor === c ? 'selected' : ''}`}
                  style={{ backgroundColor: c }}
                  onClick={() => setAccentColor(c)}
                />
              ))}
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              Отмена
            </button>
            <button
              type="submit"
              className="primary-btn"
              disabled={!title.trim()}
            >
              Создать
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
