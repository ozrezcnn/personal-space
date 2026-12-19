import React, { useEffect, useState } from 'react';
import {
  Home,
  Hourglass,
  Image as ImageIcon,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { TimerMode, TimerNode } from '../types';
import {
  POMODORO_SOUND_OPTIONS,
  playPomodoroSound,
} from '../utils/pomodoroSound';
import {
  createTimerDismissAlarmPatch,
  createTimerPausePatch,
  createTimerResetPatch,
  createTimerStartPatch,
  getTimerMetrics,
  getTimerSoundConfig,
  type TimerPatch,
} from '../utils/timerActions';

interface TimerModalProps {
  timer: TimerNode;
  onClose: () => void;
  onUpdate: (id: string, patch: TimerPatch) => void;
  onEditCover: (timer: TimerNode) => void;
  onTogglePinToHome?: (id: string) => void;
  onTogglePinToIsland?: (id: string) => void;
  onDelete: (id: string) => void;
}

const ACCENTS = ['#38bdf8', '#34d399', '#f59e0b', '#f472b6', '#a78bfa'];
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

export const TimerModal: React.FC<TimerModalProps> = ({
  timer,
  onClose,
  onUpdate,
  onEditCover,
  onTogglePinToHome,
  onTogglePinToIsland,
  onDelete,
}) => {
  const [now, setNow] = useState(() => Date.now());
  const [titleDraft, setTitleDraft] = useState(timer.title);

  useEffect(() => {
    setTitleDraft(timer.title);
  }, [timer.id, timer.title]);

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
  const soundCfg = getTimerSoundConfig(timer);

  const totalSec = Math.round(targetMs / 1000);
  const targetMinutes = Math.floor(totalSec / 60);
  const targetSeconds = totalSec % 60;

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== timer.title) {
      onUpdate(timer.id, { title: trimmed });
    } else {
      setTitleDraft(timer.title);
    }
  };

  const handleSetTarget = (mins: number, secs: number) => {
    const clampedMins = Math.max(0, Math.min(999, mins));
    const clampedSecs = Math.max(0, Math.min(59, secs));
    const nextTargetMs = Math.max(1000, (clampedMins * 60 + clampedSecs) * 1000);
    onUpdate(timer.id, {
      targetMs: nextTargetMs,
      status: 'idle',
      accumulatedMs: 0,
      runStartedAt: undefined,
      isAlarming: false,
    });
  };

  const handleModeSwitch = (nextMode: TimerMode) => {
    if (nextMode === timer.mode) return;
    onUpdate(timer.id, {
      mode: nextMode,
      status: 'idle',
      accumulatedMs: 0,
      runStartedAt: undefined,
      isAlarming: false,
    });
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
              {timer.icon || (isCountdown ? <Hourglass size={20} /> : <Timer size={20} />)}
            </span>
            <input
              type="text"
              className="text-input"
              style={{ fontWeight: 650, fontSize: 16, maxWidth: 280 }}
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {onTogglePinToIsland && (
              <button
                type="button"
                className={`icon-ghost-btn ${timer.pinnedToIsland ? 'active' : ''}`}
                style={
                  timer.pinnedToIsland
                    ? { color: activeColor, background: `${activeColor}1f` }
                    : undefined
                }
                title={
                  timer.pinnedToIsland
                    ? 'Убрать из Dynamic Island'
                    : 'Добавить в Dynamic Island (миксин)'
                }
                onClick={() => onTogglePinToIsland(timer.id)}
              >
                <PictureInPicture2 size={16} />
              </button>
            )}
            {timer.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`icon-ghost-btn ${timer.pinnedToHome ? 'active' : ''}`}
                style={
                  timer.pinnedToHome
                    ? { color: activeColor, background: `${activeColor}1f` }
                    : undefined
                }
                title={
                  timer.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(timer.id)}
              >
                <Home size={16} />
              </button>
            )}
            <button
              type="button"
              className="icon-ghost-btn"
              title="Фон виджета"
              onClick={() => onEditCover(timer)}
            >
              <ImageIcon size={16} />
            </button>
            <button
              type="button"
              className="icon-ghost-btn danger"
              title="Удалить"
              onClick={() => {
                onDelete(timer.id);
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
          {isAlarming && (
            <div
              className="pomo-status-pill running"
              style={{
                color: activeColor,
                borderColor: `${activeColor}66`,
                background: `${activeColor}1f`,
                marginBottom: 8,
              }}
            >
              <Volume2 size={13} style={{ marginRight: 5 }} />
              Время вышло! Звучит сигнал
            </div>
          )}

          {isCountdown && (
            <div className="pomo-progress-bar" style={{ maxWidth: 360, margin: '0 auto 14px' }}>
              <div
                className="pomo-progress-fill"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: activeColor,
                }}
              />
            </div>
          )}

          <div className="pomo-controls" style={{ justifyContent: 'center' }}>
            {isAlarming ? (
              <button
                type="button"
                className="pomo-ctrl-btn primary"
                style={{ color: activeColor, borderColor: `${activeColor}66` }}
                onClick={() => onUpdate(timer.id, createTimerDismissAlarmPatch())}
              >
                <Volume2 size={14} />
                <span>Выключить сигнал</span>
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
                <Pause size={14} />
                <span>Пауза</span>
              </button>
            ) : (
              <button
                type="button"
                className="pomo-ctrl-btn primary"
                style={{ color: activeColor, borderColor: `${activeColor}55` }}
                onClick={() => {
                  const ts = Date.now();
                  setNow(ts);
                  onUpdate(timer.id, createTimerStartPatch(ts));
                }}
              >
                <Play size={14} />
                <span>{timer.status === 'paused' ? 'Продолжить' : 'Старт'}</span>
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
              >
                <RotateCcw size={14} />
                <span>Сбросить</span>
              </button>
            )}
          </div>
        </div>

        <div className="tracker-modal-add-box" style={{ marginBottom: 12 }}>
          <div className="field-label" style={{ marginBottom: isCountdown ? 10 : 0 }}>
            <span>Режим работы</span>
            <div className="tracker-mode-pills">
              <button
                type="button"
                className={`tracker-pill-btn ${isCountdown ? 'active' : ''}`}
                onClick={() => handleModeSwitch('countdown')}
              >
                Обратный отсчёт
              </button>
              <button
                type="button"
                className={`tracker-pill-btn ${!isCountdown ? 'active' : ''}`}
                onClick={() => handleModeSwitch('stopwatch')}
              >
                Секундомер
              </button>
            </div>
          </div>

          {isCountdown && (
            <>
              <div className="field-label" style={{ marginBottom: 10 }}>
                <span>Пресеты</span>
                <div className="tracker-mode-pills">
                  {COUNTDOWN_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      className={`tracker-pill-btn ${
                        targetMs === p.ms ? 'active' : ''
                      }`}
                      onClick={() =>
                        handleSetTarget(Math.floor(p.ms / 60_000), 0)
                      }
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
                    value={targetMinutes}
                    onChange={(e) =>
                      handleSetTarget(Number(e.target.value) || 0, targetSeconds)
                    }
                  />
                </label>

                <label className="field-label">
                  <span>Секунды</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    className="text-input"
                    value={targetSeconds}
                    onChange={(e) =>
                      handleSetTarget(targetMinutes, Number(e.target.value) || 0)
                    }
                  />
                </label>
              </div>
            </>
          )}
        </div>

        <div className="tracker-modal-add-box pomo-sound-box">
          <div className="pomo-sound-header">
            <span className="pomo-sound-title">
              {soundCfg.enabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              <span>Звук по завершении</span>
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="pomo-ctrl-btn"
                onClick={() =>
                  playPomodoroSound({ ...soundCfg, enabled: true })
                }
                title="Прослушать выбранный звук"
              >
                <Play size={12} />
                <span>Тест</span>
              </button>
              <button
                type="button"
                className={`pomo-ctrl-btn ${soundCfg.enabled ? 'is-on' : ''}`}
                onClick={() =>
                  onUpdate(timer.id, { soundEnabled: !soundCfg.enabled })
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
                onUpdate(timer.id, { soundVolume: Number(e.target.value) })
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
                  onUpdate(timer.id, { soundId: opt.id });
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
                  timer.accentColor === c ? 'selected' : ''
                }`}
                style={{ backgroundColor: c }}
                onClick={() => onUpdate(timer.id, { accentColor: c })}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
