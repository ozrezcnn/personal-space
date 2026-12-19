import React, { useEffect, useState } from 'react';
import { Calendar, Clock, Image as ImageIcon, Plus, Trash2, X } from 'lucide-react';
import type { TrackerEntry, TrackerNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import {
  formatIntervalBetween,
  formatRelativeTime,
  formatTrackerDateTime,
  toDateTimeLocalValue,
} from '../utils/relativeTime';

interface TrackerModalProps {
  tracker: TrackerNode;
  onClose: () => void;
  onUpdate: (
    id: string,
    patch: Partial<
      Pick<TrackerNode, 'title' | 'icon' | 'accentColor' | 'coverImage' | 'entries'>
    >
  ) => void;
  onEditCover: (tracker: TrackerNode) => void;
}

const ACCENTS = ['#34d399', '#60a5fa', '#fbbf24', '#a78bfa', '#f472b6'];
const ICONS = ['🏋️', '🔥', '💧', '🌿', '✂️', '🚗', '💊', '📅'];

export const TrackerModal: React.FC<TrackerModalProps> = ({
  tracker,
  onClose,
  onUpdate,
  onEditCover,
}) => {
  const [title, setTitle] = useState(tracker.title);
  const [customDate, setCustomDate] = useState(() =>
    toDateTimeLocalValue(Date.now())
  );
  const [entryNote, setEntryNote] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const resolvedCover = useResolvedImage(tracker.coverImage);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const sorted = [...tracker.entries].sort((a, b) => b.timestamp - a.timestamp);
  const color = tracker.accentColor || 'var(--accent)';

  const handleTitleBlur = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== tracker.title) {
      onUpdate(tracker.id, { title: trimmed });
    } else if (!trimmed) {
      setTitle(tracker.title);
    }
  };

  const addEntry = (timestamp: number) => {
    const newEntry: TrackerEntry = {
      id: `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      note: entryNote.trim() || undefined,
    };
    onUpdate(tracker.id, { entries: [newEntry, ...tracker.entries] });
    setEntryNote('');
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customDate) return;
    const parsed = new Date(customDate).getTime();
    if (!Number.isNaN(parsed)) {
      addEntry(parsed);
    }
  };

  const handleDeleteEntry = (entryId: string) => {
    onUpdate(tracker.id, {
      entries: tracker.entries.filter((e) => e.id !== entryId),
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
            <span className="tracker-modal-emoji">{tracker.icon || '📅'}</span>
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
              onClick={() => onEditCover(tracker)}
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

        <div className="tracker-modal-customize">
          <div className="tracker-icon-row">
            {ICONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={`tracker-icon-btn ${tracker.icon === emoji ? 'selected' : ''}`}
                onClick={() => onUpdate(tracker.id, { icon: emoji })}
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
                onClick={() => onUpdate(tracker.id, { accentColor: c })}
              />
            ))}
          </div>
        </div>

        <form onSubmit={handleAddCustom} className="tracker-modal-add-box">
          <div className="tracker-modal-presets">
            <button
              type="button"
              className="primary-btn"
              onClick={() => addEntry(Date.now())}
            >
              <Clock size={14} />
              <span>Отметить сейчас</span>
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => {
                const d = new Date();
                d.setDate(d.getDate() - 1);
                addEntry(d.getTime());
              }}
            >
              <Calendar size={14} />
              <span>Вчера</span>
            </button>
          </div>

          <div className="tracker-modal-custom-row">
            <input
              type="datetime-local"
              className="text-input"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
            />
            <input
              type="text"
              className="text-input"
              value={entryNote}
              onChange={(e) => setEntryNote(e.target.value)}
              placeholder="Комментарий (необяз.)"
            />
            <button type="submit" className="ghost-btn" title="Добавить дату">
              <Plus size={15} />
              <span>Добавить</span>
            </button>
          </div>
        </form>

        <div className="tracker-history-section">
          <div className="tracker-history-header">
            <span>История отметок</span>
            <span className="tracker-history-count">{sorted.length}</span>
          </div>

          {sorted.length === 0 ? (
            <div className="tracker-history-empty">
              Отметок пока нет. Нажмите «Отметить сейчас» или выберите дату выше.
            </div>
          ) : (
            <div className="tracker-history-list">
              {sorted.map((entry, idx) => {
                const prev = sorted[idx + 1];
                return (
                  <div key={entry.id} className="tracker-history-row">
                    <div className="tracker-history-main">
                      <span
                        className="tracker-history-rel"
                        style={idx === 0 ? { color } : undefined}
                      >
                        {formatRelativeTime(entry.timestamp, now)}
                      </span>
                      <span className="tracker-history-date">
                        {formatTrackerDateTime(entry.timestamp, now)}
                      </span>
                      {entry.note && (
                        <span className="tracker-history-note">{entry.note}</span>
                      )}
                    </div>

                    <div className="tracker-history-right">
                      {prev && (
                        <span
                          className="tracker-interval-pill"
                          title="Прошло с предыдущей отметки"
                        >
                          +{formatIntervalBetween(entry.timestamp, prev.timestamp)}
                        </span>
                      )}
                      <button
                        type="button"
                        className="note-action-btn danger"
                        title="Удалить отметку"
                        onClick={() => handleDeleteEntry(entry.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
