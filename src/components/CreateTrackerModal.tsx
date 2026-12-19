import React, { useState } from 'react';
import { X } from 'lucide-react';
import { toDateTimeLocalValue } from '../utils/relativeTime';

interface CreateTrackerModalProps {
  onClose: () => void;
  onCreate: (data: {
    title: string;
    icon?: string;
    accentColor: string;
    initialTimestamp?: number;
  }) => void;
}

const ACCENTS = ['#34d399', '#60a5fa', '#fbbf24', '#a78bfa', '#f472b6'];
const ICONS = ['🏋️', '🔥', '💧', '🌿', '✂️', '🚗', '💊', '📅'];

export const CreateTrackerModal: React.FC<CreateTrackerModalProps> = ({
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState<string>('🏋️');
  const [accentColor, setAccentColor] = useState(ACCENTS[0]);
  const [initialMode, setInitialMode] = useState<'now' | 'custom' | 'empty'>('now');
  const [customDate, setCustomDate] = useState(() => toDateTimeLocalValue(Date.now()));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    let initialTimestamp: number | undefined;
    if (initialMode === 'now') {
      initialTimestamp = Date.now();
    } else if (initialMode === 'custom' && customDate) {
      const parsed = new Date(customDate).getTime();
      if (!Number.isNaN(parsed)) initialTimestamp = parsed;
    }

    onCreate({
      title: title.trim(),
      icon,
      accentColor,
      initialTimestamp,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Новый трекер даты</h2>
          <button type="button" className="icon-ghost-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="field-label">
            <span>Название события</span>
            <input
              type="text"
              className="text-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Последняя тренировка, Полив цветов"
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

          <div className="field-label">
            <span>Первая отметка</span>
            <div className="tracker-mode-pills">
              <button
                type="button"
                className={`tracker-pill-btn ${initialMode === 'now' ? 'active' : ''}`}
                onClick={() => setInitialMode('now')}
              >
                Сейчас
              </button>
              <button
                type="button"
                className={`tracker-pill-btn ${initialMode === 'custom' ? 'active' : ''}`}
                onClick={() => setInitialMode('custom')}
              >
                Выбрать дату
              </button>
              <button
                type="button"
                className={`tracker-pill-btn ${initialMode === 'empty' ? 'active' : ''}`}
                onClick={() => setInitialMode('empty')}
              >
                Пока пусто
              </button>
            </div>
            {initialMode === 'custom' && (
              <input
                type="datetime-local"
                className="text-input tracker-datetime-input"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
              />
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
