import React, { useState } from 'react';
import { Play, Volume2, VolumeX, X } from 'lucide-react';
import type { TimerMode, TimerSoundId } from '../types';
import {
  POMODORO_SOUND_OPTIONS,
  getPomodoroSoundSettings,
  playPomodoroSound,
} from '../utils/pomodoroSound';

interface CreateTimerModalProps {
  onClose: () => void;
  onCreate: (data: {
    title: string;
    icon?: string;
    accentColor: string;
    mode: TimerMode;
    targetMs: number;
    soundEnabled: boolean;
    soundId: TimerSoundId;
    soundVolume: number;
  }) => void;
}

const ACCENTS = ['#38bdf8', '#34d399', '#f59e0b', '#f472b6', '#a78bfa'];
const ICONS = ['⏱️', '⏳', '🔔', '🍳', '🏃', '☕', '⚡', '🎯'];
const COUNTDOWN_PRESETS = [
  { label: '1 мин', ms: 60_000 },
  { label: '3 мин', ms: 180_000 },
  { label: '5 мин', ms: 300_000 },
  { label: '10 мин', ms: 600_000 },
  { label: '15 мин', ms: 900_000 },
  { label: '30 мин', ms: 1_800_000 },
  { label: '45 мин', ms: 2_700_000 },
  { label: '60 мин', ms: 3_600_000 },
];

export const CreateTimerModal: React.FC<CreateTimerModalProps> = ({
  onClose,
  onCreate,
}) => {
  const defaultSound = getPomodoroSoundSettings();
  const [mode, setMode] = useState<TimerMode>('countdown');
  const [title, setTitle] = useState('Таймер');
  const [icon, setIcon] = useState('⏳');
  const [accentColor, setAccentColor] = useState(ACCENTS[0]);
  const [minutes, setMinutes] = useState(5);
  const [seconds, setSeconds] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(defaultSound.enabled);
  const [soundId, setSoundId] = useState<TimerSoundId>(defaultSound.soundId);
  const [soundVolume, setSoundVolume] = useState(defaultSound.volume);

  const totalTargetMs = Math.max(
    1000,
    (Math.max(0, minutes || 0) * 60 + Math.max(0, seconds || 0)) * 1000
  );

  const handleModeChange = (nextMode: TimerMode) => {
    setMode(nextMode);
    if (title === 'Таймер' && nextMode === 'stopwatch') {
      setTitle('Секундомер');
      if (icon === '⏳') setIcon('⏱️');
    } else if (title === 'Секундомер' && nextMode === 'countdown') {
      setTitle('Таймер');
      if (icon === '⏱️') setIcon('⏳');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreate({
      title: title.trim(),
      icon,
      accentColor,
      mode,
      targetMs: totalTargetMs,
      soundEnabled,
      soundId,
      soundVolume,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Новый таймер / секундомер</h2>
          <button type="button" className="icon-ghost-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="field-label">
            <span>Режим</span>
            <div className="tracker-mode-pills">
              <button
                type="button"
                className={`tracker-pill-btn ${mode === 'countdown' ? 'active' : ''}`}
                onClick={() => handleModeChange('countdown')}
              >
                Обратный отсчёт
              </button>
              <button
                type="button"
                className={`tracker-pill-btn ${mode === 'stopwatch' ? 'active' : ''}`}
                onClick={() => handleModeChange('stopwatch')}
              >
                Секундомер
              </button>
            </div>
          </div>

          <label className="field-label">
            <span>Название</span>
            <input
              type="text"
              className="text-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Чай, Разминка, Спринт"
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

          {mode === 'countdown' && (
            <>
              <div className="field-label">
                <span>Пресеты времени</span>
                <div className="tracker-mode-pills">
                  {COUNTDOWN_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      className={`tracker-pill-btn ${
                        totalTargetMs === p.ms ? 'active' : ''
                      }`}
                      onClick={() => {
                        setMinutes(Math.floor(p.ms / 60_000));
                        setSeconds(0);
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="modal-two-col">
                <label className="field-label">
                  <span>Минуты</span>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    className="text-input"
                    value={minutes}
                    onChange={(e) => setMinutes(Math.max(0, Number(e.target.value)))}
                  />
                </label>

                <label className="field-label">
                  <span>Секунды</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    className="text-input"
                    value={seconds}
                    onChange={(e) =>
                      setSeconds(Math.max(0, Math.min(59, Number(e.target.value))))
                    }
                  />
                </label>
              </div>

              <div className="tracker-modal-add-box pomo-sound-box">
                <div className="pomo-sound-header">
                  <span className="pomo-sound-title">
                    {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                    <span>Звук по завершении</span>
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
                      title="Прослушать выбранный звук"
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
            </>
          )}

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
              disabled={!title.trim() || (mode === 'countdown' && totalTargetMs < 1000)}
            >
              Создать
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
