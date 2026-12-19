import React, { useEffect, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DeadlineCompletionEntry,
  DeadlineNode,
  DeadlineRepeat,
} from '../types';
import { useResolvedImage } from '../utils/blobStore';
import { advanceDueDate, formatRepeatLabel } from '../utils/deadlineUtils';
import {
  formatElapsedCompound,
  formatRelativeTime,
  formatTrackerDateTime,
  toDateTimeLocalValue,
} from '../utils/relativeTime';

interface DeadlineModalProps {
  deadline: DeadlineNode;
  onClose: () => void;
  onUpdate: (
    id: string,
    patch: Partial<
      Pick<
        DeadlineNode,
        | 'title'
        | 'icon'
        | 'accentColor'
        | 'coverImage'
        | 'dueAt'
        | 'repeat'
        | 'customDays'
        | 'completedAt'
        | 'showOnHomeWhenDue'
        | 'history'
      >
    >
  ) => void;
  onEditCover: (deadline: DeadlineNode) => void;
}

const ACCENTS = ['#60a5fa', '#34d399', '#fbbf24', '#a78bfa', '#f472b6'];
const ICONS = ['🏠', '💳', '🌐', '✈️', '🎂', '🚗', '💊', '📅'];

export const DeadlineModal: React.FC<DeadlineModalProps> = ({
  deadline,
  onClose,
  onUpdate,
  onEditCover,
}) => {
  const [title, setTitle] = useState(deadline.title);
  const [dueInput, setDueInput] = useState(() =>
    toDateTimeLocalValue(deadline.dueAt)
  );
  const [customDaysInput, setCustomDaysInput] = useState(
    String(deadline.customDays || 14)
  );
  const [doneNote, setDoneNote] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const resolvedCover = useResolvedImage(deadline.coverImage);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const isOneOffDone =
    deadline.repeat === 'none' && Boolean(deadline.completedAt);
  const isOverdue = !isOneOffDone && deadline.dueAt <= now;
  const color = deadline.accentColor || '#60a5fa';
  const heroColor = isOneOffDone
    ? '#34d399'
    : isOverdue
      ? '#f87171'
      : color;

  const handleTitleBlur = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== deadline.title) {
      onUpdate(deadline.id, { title: trimmed });
    } else if (!trimmed) {
      setTitle(deadline.title);
    }
  };

  const handleSaveDue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dueInput) return;
    const parsed = new Date(dueInput).getTime();
    if (!Number.isNaN(parsed)) {
      onUpdate(deadline.id, { dueAt: parsed, completedAt: undefined });
    }
  };

  const handleComplete = () => {
    const ts = Date.now();
    setNow(ts);
    const entry: DeadlineCompletionEntry = {
      id: `dl-${ts.toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      dueAt: deadline.dueAt,
      completedAt: ts,
      wasOverdue: ts > deadline.dueAt,
      note: doneNote.trim() || undefined,
    };

    if (deadline.repeat === 'none') {
      onUpdate(deadline.id, {
        completedAt: ts,
        history: [entry, ...deadline.history],
      });
    } else {
      const nextDue = advanceDueDate(
        deadline.dueAt,
        deadline.repeat,
        deadline.customDays,
        ts
      );
      setDueInput(toDateTimeLocalValue(nextDue));
      onUpdate(deadline.id, {
        dueAt: nextDue,
        completedAt: undefined,
        history: [entry, ...deadline.history],
      });
    }
    setDoneNote('');
  };

  const handleReactivate = () => {
    onUpdate(deadline.id, { completedAt: undefined });
  };

  const handleDeleteHistory = (entryId: string) => {
    onUpdate(deadline.id, {
      history: deadline.history.filter((h) => h.id !== entryId),
    });
  };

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
            <span className="tracker-modal-emoji">{deadline.icon || '📅'}</span>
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => onEditCover(deadline)}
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

        <div className="streak-modal-hero">
          <div>
            <div className="streak-caption" style={{ color: heroColor }}>
              {isOneOffDone
                ? 'Выполнено'
                : isOverdue
                  ? 'Просрочено · до события'
                  : 'До события'}
            </div>
            <div className="streak-modal-elapsed" style={{ color: heroColor }}>
              {isOneOffDone
                ? formatTrackerDateTime(deadline.completedAt!, now)
                : isOverdue
                  ? formatRelativeTime(deadline.dueAt, now)
                  : formatElapsedCompound(now, deadline.dueAt)}
            </div>
          </div>
          <span className="streak-best-pill">
            {formatRepeatLabel(deadline.repeat, deadline.customDays)}
          </span>
        </div>

        <div className="tracker-modal-customize">
          <div className="tracker-icon-row">
            {ICONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={`tracker-icon-btn ${
                  deadline.icon === emoji ? 'selected' : ''
                }`}
                onClick={() => onUpdate(deadline.id, { icon: emoji })}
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
                onClick={() => onUpdate(deadline.id, { accentColor: c })}
              />
            ))}
          </div>
        </div>

        <div className="tracker-modal-add-box">
          <form onSubmit={handleSaveDue} className="streak-start-row">
            <label className="field-label" style={{ flex: 1 }}>
              <span>Дата и время события</span>
              <input
                type="datetime-local"
                className="text-input"
                value={dueInput}
                onChange={(e) => setDueInput(e.target.value)}
              />
            </label>
            <button
              type="submit"
              className="ghost-btn"
              style={{ alignSelf: 'flex-end', height: 38 }}
              title="Обновить дату"
            >
              <Save size={14} />
              <span>Задать</span>
            </button>
          </form>

          <div className="modal-two-col">
            <label className="field-label">
              <span>Повторение</span>
              <select
                className="text-input"
                value={deadline.repeat}
                onChange={(e) =>
                  onUpdate(deadline.id, {
                    repeat: e.target.value as DeadlineRepeat,
                    completedAt: undefined,
                  })
                }
              >
                <option value="none">Разовое событие</option>
                <option value="weekly">Раз в неделю</option>
                <option value="monthly">Раз в месяц</option>
                <option value="yearly">Раз в год</option>
                <option value="custom_days">Каждые N дней</option>
              </select>
            </label>

            {deadline.repeat === 'custom_days' && (
              <label className="field-label">
                <span>Интервал (дней)</span>
                <input
                  type="number"
                  min={1}
                  className="text-input"
                  value={customDaysInput}
                  onChange={(e) => setCustomDaysInput(e.target.value)}
                  onBlur={() => {
                    const n = Math.max(1, Number(customDaysInput) || 14);
                    setCustomDaysInput(String(n));
                    onUpdate(deadline.id, { customDays: n });
                  }}
                />
              </label>
            )}
          </div>

          <label className="streak-checkbox-row">
            <input
              type="checkbox"
              checked={deadline.showOnHomeWhenDue !== false}
              onChange={(e) =>
                onUpdate(deadline.id, { showOnHomeWhenDue: e.target.checked })
              }
            />
            <span>Выводить на главный экран при наступлении времени</span>
          </label>

          <div className="streak-reset-row">
            {isOneOffDone ? (
              <button
                type="button"
                className="ghost-btn"
                style={{ gridColumn: '1 / -1', justifyContent: 'center' }}
                onClick={handleReactivate}
              >
                <RotateCcw size={14} />
                <span>Возобновить отсчёт</span>
              </button>
            ) : (
              <>
                <input
                  type="text"
                  className="text-input"
                  value={doneNote}
                  onChange={(e) => setDoneNote(e.target.value)}
                  placeholder="Комментарий к выполнению (необяз.)"
                />
                <button
                  type="button"
                  className="primary-btn"
                  onClick={handleComplete}
                >
                  <Check size={14} />
                  <span>Выполнено</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="tracker-history-section">
          <div className="tracker-history-header">
            <span>История выполнений</span>
            <span className="tracker-history-count">
              {deadline.history.length}
            </span>
          </div>

          {deadline.history.length === 0 ? (
            <div className="tracker-history-empty">
              Пока нет отметок о выполнении.
            </div>
          ) : (
            <div className="tracker-history-list">
              {deadline.history.map((entry) => (
                <div key={entry.id} className="tracker-history-row">
                  <div className="tracker-history-main">
                    <span
                      className="tracker-history-rel"
                      style={{
                        color: entry.wasOverdue ? '#f87171' : '#34d399',
                      }}
                    >
                      {entry.wasOverdue ? 'С опозданием' : 'Вовремя'} ·{' '}
                      {formatTrackerDateTime(entry.completedAt, now)}
                    </span>
                    <span className="tracker-history-date">
                      Срок был: {formatTrackerDateTime(entry.dueAt, now)}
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
