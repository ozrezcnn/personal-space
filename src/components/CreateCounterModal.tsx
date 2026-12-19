import React, { useState } from 'react';
import { Play, Volume2, VolumeX, X } from 'lucide-react';
import type { TimerSoundId } from '../types';
import {
  POMODORO_SOUND_OPTIONS,
  getPomodoroSoundSettings,
  playPomodoroSound,
} from '../utils/pomodoroSound';

interface CreateCounterModalProps {
  onClose: () => void;
  onCreate: (data: {
    title: string;
    icon?: string;
    accentColor: string;
    step: number;
    unit: string;
    dailyGoal?: number;
    reminderEnabled: boolean;
    reminderIntervalMinutes: number;
    reminderIdleThresholdSeconds: number;
    reminderRequireActivity: boolean;
    soundEnabled: boolean;
    soundId: TimerSoundId;
    soundVolume: number;
  }) => void;
}

const ACCENTS = ['#38bdf8', '#34d399', '#fbbf24', '#a78bfa', '#f472b6'];
const ICONS = ['💧', '☕', '💪', '💊', '🍎', '🔥', '📚', '✨'];
const PRESETS = [
  {
    label: '💧 Вода · +200мл',
    title: 'Вода',
    icon: '💧',
    step: 200,
    unit: 'мл',
    goal: '2000',
    accent: '#38bdf8',
  },
  {
    label: '☕ Кофе · +1',
    title: 'Кофе',
    icon: '☕',
    step: 1,
    unit: 'шт',
    goal: '3',
    accent: '#fbbf24',
  },
  {
    label: '💪 Отжимания · +10',
    title: 'Отжимания',
    icon: '💪',
    step: 10,
    unit: '',
    goal: '100',
    accent: '#34d399',
  },
  {
    label: '💊 Витамины · +1',
    title: 'Витамины',
    icon: '💊',
    step: 1,
    unit: 'шт',
    goal: '2',
    accent: '#a78bfa',
  },
];

export const CreateCounterModal: React.FC<CreateCounterModalProps> = ({
  onClose,
  onCreate,
}) => {
  const defaultSound = getPomodoroSoundSettings();
  const [title, setTitle] = useState('Вода');
  const [icon, setIcon] = useState('💧');
  const [accentColor, setAccentColor] = useState(ACCENTS[0]);
  const [step, setStep] = useState(200);
  const [unit, setUnit] = useState('мл');
  const [dailyGoal, setDailyGoal] = useState('2000');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderIntervalMinutes, setReminderIntervalMinutes] = useState(45);
  const [reminderIdleThresholdSeconds, setReminderIdleThresholdSeconds] =
    useState(60);
  const [reminderRequireActivity, setReminderRequireActivity] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(defaultSound.enabled);
  const [soundId, setSoundId] = useState<TimerSoundId>(defaultSound.soundId);
  const [soundVolume, setSoundVolume] = useState(defaultSound.volume);

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setTitle(p.title);
    setIcon(p.icon);
    setStep(p.step);
    setUnit(p.unit);
    setDailyGoal(p.goal);
    setAccentColor(p.accent);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const goalNum = Number(dailyGoal);
    onCreate({
      title: title.trim(),
      icon,
      accentColor,
      step: Math.max(1, step || 1),
      unit: unit.trim(),
      dailyGoal: goalNum > 0 ? goalNum : undefined,
      reminderEnabled,
      reminderIntervalMinutes: Math.max(1, reminderIntervalMinutes || 45),
      reminderIdleThresholdSeconds: Math.max(
        10,
        reminderIdleThresholdSeconds || 60
      ),
      reminderRequireActivity,
      soundEnabled,
      soundId,
      soundVolume,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Дневной счётчик</h2>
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
              placeholder="Например: Вода, Кофе, Подходы"
              autoFocus
            />
          </label>

          <div className="field-label">
            <span>Иконка (будет в Dynamic Island)</span>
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
              <span>Шаг на + (сколько добавить)</span>
              <input
                type="number"
                min={1}
                className="text-input"
                value={step}
                onChange={(e) => setStep(Math.max(1, Number(e.target.value) || 1))}
              />
            </label>

            <label className="field-label">
              <span>Единица (необяз.)</span>
              <input
                type="text"
                className="text-input"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="мл, шт, г..."
              />
            </label>
          </div>

          <label className="field-label">
            <span>Цель на день (необяз.)</span>
            <input
              type="number"
              min={1}
              className="text-input"
              value={dailyGoal}
              onChange={(e) => setDailyGoal(e.target.value)}
              placeholder="Например: 2000"
            />
          </label>

          <div className="tracker-modal-add-box pomo-sound-box">
            <label className="streak-checkbox-row" style={{ marginBottom: reminderEnabled ? 10 : 0 }}>
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
              />
              <span>Интервальное напоминание (анимация эмодзи в айленде)</span>
            </label>

            {reminderEnabled && (
              <>
                <div className="modal-two-col" style={{ marginBottom: 10 }}>
                  <label className="field-label">
                    <span>Интервал (мин)</span>
                    <input
                      type="number"
                      min={1}
                      max={480}
                      className="text-input"
                      value={reminderIntervalMinutes}
                      onChange={(e) =>
                        setReminderIntervalMinutes(
                          Math.max(1, Number(e.target.value) || 1)
                        )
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
                      value={reminderIdleThresholdSeconds}
                      disabled={!reminderRequireActivity}
                      onChange={(e) =>
                        setReminderIdleThresholdSeconds(
                          Math.max(10, Number(e.target.value) || 60)
                        )
                      }
                    />
                  </label>
                </div>

                <label className="streak-checkbox-row" style={{ marginBottom: 10 }}>
                  <input
                    type="checkbox"
                    checked={reminderRequireActivity}
                    onChange={(e) =>
                      setReminderRequireActivity(e.target.checked)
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
