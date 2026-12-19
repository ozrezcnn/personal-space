import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Image as ImageIcon,
  RotateCcw,
  Save,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import type { StreakHistoryEntry, StreakNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import {
  formatElapsedCompound,
  formatTrackerDateTime,
  toDateTimeLocalValue,
} from '../utils/relativeTime';

interface StreakModalProps {
  streak: StreakNode;
  onClose: () => void;
  onUpdate: (
    id: string,
    patch: Partial<
      Pick<
        StreakNode,
        | 'title'
        | 'startedAt'
        | 'goalDays'
        | 'thresholdMode'
        | 'showOnHomeWhenExceeded'
        | 'icon'
        | 'accentColor'
        | 'coverImage'
        | 'history'
      >
    >
  ) => void;
  onEditCover: (streak: StreakNode) => void;
}

const DANGER_RED = '#f87171';

const ACCENTS = ['#34d399', '#60a5fa', '#fbbf24', '#a78bfa', '#f472b6'];
const ICONS = ['🛡️', '🚫', '🍷', '🚬', '🍬', '📱', '💪', '✨'];

export const StreakModal: React.FC<StreakModalProps> = ({
  streak,
  onClose,
  onUpdate,
  onEditCover,
}) => {
  const [title, setTitle] = useState(streak.title);
  const [startInput, setStartInput] = useState(() =>
    toDateTimeLocalValue(streak.startedAt)
  );
  const [goalInput, setGoalInput] = useState(
    streak.goalDays ? String(streak.goalDays) : ''
  );
  const [resetNote, setResetNote] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const resolvedCover = useResolvedImage(streak.coverImage);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const color = streak.accentColor || 'var(--accent)';
  const thresholdMode = streak.thresholdMode ?? 'goal';
  const isLimitMode = thresholdMode === 'limit';
  const elapsedMs = Math.max(0, now - streak.startedAt);
  const elapsedDays = elapsedMs / (24 * 60 * 60 * 1000);
  const isLimitExceeded =
    isLimitMode && Boolean(streak.goalDays) && elapsedDays >= streak.goalDays!;
  const displayColor = isLimitExceeded ? DANGER_RED : color;

  const handleTitleBlur = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== streak.title) {
      onUpdate(streak.id, { title: trimmed });
    } else if (!trimmed) {
      setTitle(streak.title);
    }
  };

  const handleGoalBlur = () => {
    const n = goalInput.trim() ? Number(goalInput) : undefined;
    const validGoal = n && !Number.isNaN(n) && n > 0 ? Math.round(n) : undefined;
    if (validGoal !== streak.goalDays) {
      onUpdate(streak.id, { goalDays: validGoal });
    }
  };

  const handleSaveStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startInput) return;
    const parsed = new Date(startInput).getTime();
    if (!Number.isNaN(parsed)) {
      onUpdate(streak.id, { startedAt: parsed });
    }
  };

  const handleResetStreak = () => {
    const currentNow = Date.now();
    const entry: StreakHistoryEntry = {
      id: `st-${currentNow.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      startedAt: streak.startedAt,
      endedAt: currentNow,
      note: resetNote.trim() || undefined,
    };
    onUpdate(streak.id, {
      startedAt: currentNow,
      history: [entry, ...streak.history],
    });
    setStartInput(toDateTimeLocalValue(currentNow));
    setResetNote('');
    setNow(currentNow);
  };

  const handleDeleteHistory = (entryId: string) => {
    onUpdate(streak.id, {
      history: streak.history.filter((h) => h.id !== entryId),
    });
  };

  const bestMs = Math.max(
    Math.max(0, now - streak.startedAt),
    ...streak.history.map((h) => Math.max(0, h.endedAt - h.startedAt))
  );
  const bestDays = Math.floor(bestMs / (24 * 60 * 60 * 1000));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card tracker-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        {resolvedCover && (
          <div className="tracker-modal-banner">
            <img src={resolvedCover} alt="" />
          </div>
        )}

        <div className="modal-header">
          <div className="tracker-modal-title-wrap">
            <span className="tracker-modal-emoji">{streak.icon || '🛡️'}</span>
            <input
              type="text"
              className="tracker-modal-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={handleTitleBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => onEditCover(streak)}
              title="Фон / баннер виджета"
            >
              <ImageIcon size={15} />
              <span>Баннер</span>
            </button>
            <button type="button" className="icon-ghost-btn" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className={`streak-modal-hero ${isLimitExceeded ? 'is-limit-exceeded' : ''}`}>
          <div>
            <div
              className="streak-caption"
              style={isLimitExceeded ? { color: DANGER_RED } : undefined}
            >
              {isLimitExceeded ? (
                <>
                  <AlertCircle
                    size={11}
                    style={{ display: 'inline', marginRight: 4, verticalAlign: '-1px' }}
                  />
                  Превышен лимит ({streak.goalDays} дн)
                </>
              ) : (
                'Прошло времени'
              )}
            </div>
            <div className="streak-modal-elapsed" style={{ color: displayColor }}>
              {formatElapsedCompound(streak.startedAt, now)}
            </div>
          </div>
          <div className="streak-best-pill" title="Рекорд">
            <Trophy size={13} />
            <span>Рекорд: {bestDays} дн</span>
          </div>
        </div>

        <div className="tracker-modal-customize">
          <div className="tracker-icon-row">
            {ICONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={`tracker-icon-btn ${streak.icon === emoji ? 'selected' : ''}`}
                onClick={() => onUpdate(streak.id, { icon: emoji })}
              >
                {emoji}
              </button>
            ))}
          </div>
          <div className="accent-dots-row">
            {ACCENTS.map((c) => (
              <button
                key={c}
                type="button"
                className={`accent-dot-btn ${color === c ? 'selected' : ''}`}
                style={{ backgroundColor: c }}
                onClick={() => onUpdate(streak.id, { accentColor: c })}
              />
            ))}
          </div>
        </div>

        <div className="tracker-modal-add-box">
          <div className="field-label">
            <span>Режим порога</span>
            <div className="tracker-mode-pills">
              <button
                type="button"
                className={`tracker-pill-btn ${!isLimitMode ? 'active' : ''}`}
                onClick={() => onUpdate(streak.id, { thresholdMode: 'goal' })}
              >
                Цель (хорошо)
              </button>
              <button
                type="button"
                className={`tracker-pill-btn ${isLimitMode ? 'active' : ''}`}
                onClick={() =>
                  onUpdate(streak.id, {
                    thresholdMode: 'limit',
                    showOnHomeWhenExceeded: streak.showOnHomeWhenExceeded ?? true,
                  })
                }
              >
                Лимит (плохо после N дн.)
              </button>
            </div>
          </div>

          {isLimitMode && (
            <label className="streak-checkbox-row">
              <input
                type="checkbox"
                checked={streak.showOnHomeWhenExceeded !== false}
                onChange={(e) =>
                  onUpdate(streak.id, { showOnHomeWhenExceeded: e.target.checked })
                }
              />
              <span>Выводить на главный экран при превышении лимита</span>
            </label>
          )}

          <form onSubmit={handleSaveStart} className="streak-start-row">
            <label className="field-label" style={{ flex: 1 }}>
              <span>Дата и время старта</span>
              <input
                type="datetime-local"
                className="text-input"
                value={startInput}
                onChange={(e) => setStartInput(e.target.value)}
              />
            </label>
            <label className="field-label" style={{ width: '104px' }}>
              <span>{isLimitMode ? 'Лимит (дн)' : 'Цель (дн)'}</span>
              <input
                type="number"
                min={1}
                className="text-input"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                onBlur={handleGoalBlur}
                placeholder={isLimitMode ? '4' : '30'}
              />
            </label>
            <button
              type="submit"
              className="ghost-btn"
              style={{ alignSelf: 'flex-end', height: '38px' }}
              title="Сохранить дату старта"
            >
              <Save size={14} />
              <span>Задать</span>
            </button>
          </form>

          <div className="streak-reset-row">
            <input
              type="text"
              className="text-input"
              value={resetNote}
              onChange={(e) => setResetNote(e.target.value)}
              placeholder="Причина сброса (необяз.)"
            />
            <button
              type="button"
              className="ghost-btn danger-outline-btn"
              onClick={handleResetStreak}
            >
              <RotateCcw size={14} />
              <span>Сбросить</span>
            </button>
          </div>
        </div>

        <div className="tracker-history-section">
          <div className="tracker-history-header">
            <span>Прошлые попытки</span>
            <span className="tracker-history-count">{streak.history.length}</span>
          </div>

          {streak.history.length === 0 ? (
            <div className="tracker-history-empty">
              Сбросов пока не было — так держать!
            </div>
          ) : (
            <div className="tracker-history-list">
              {streak.history.map((entry) => (
                <div key={entry.id} className="tracker-history-row">
                  <div className="tracker-history-main">
                    <span className="tracker-history-rel">
                      {formatElapsedCompound(entry.startedAt, entry.endedAt)}
                    </span>
                    <span className="tracker-history-date">
                      {formatTrackerDateTime(entry.startedAt, now)} →{' '}
                      {formatTrackerDateTime(entry.endedAt, now)}
                    </span>
                    {entry.note && (
                      <span className="tracker-history-note">{entry.note}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="note-action-btn danger"
                    title="Удалить запись"
                    onClick={() => handleDeleteHistory(entry.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
