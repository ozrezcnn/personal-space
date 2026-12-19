import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { StreakThresholdMode } from '../types';
import { toDateTimeLocalValue } from '../utils/relativeTime';

interface CreateStreakModalProps {
  onClose: () => void;
  onCreate: (data: {
    title: string;
    icon?: string;
    accentColor: string;
    startedAt: number;
    goalDays?: number;
    thresholdMode: StreakThresholdMode;
    showOnHomeWhenExceeded: boolean;
  }) => void;
}

const ACCENTS = ['#34d399', '#60a5fa', '#fbbf24', '#a78bfa', '#f472b6'];
const ICONS = ['🛡️', '🚫', '🍷', '🚬', '🍬', '📱', '💪', '✨'];

export const CreateStreakModal: React.FC<CreateStreakModalProps> = ({
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState<string>('🛡️');
  const [accentColor, setAccentColor] = useState(ACCENTS[0]);
  const [startMode, setStartMode] = useState<'now' | 'custom'>('now');
  const [customDate, setCustomDate] = useState(() =>
    toDateTimeLocalValue(Date.now())
  );
  const [goalDays, setGoalDays] = useState('');
  const [thresholdMode, setThresholdMode] = useState<StreakThresholdMode>('goal');
  const [showOnHomeWhenExceeded, setShowOnHomeWhenExceeded] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    let startedAt = Date.now();
    if (startMode === 'custom' && customDate) {
      const parsed = new Date(customDate).getTime();
      if (!Number.isNaN(parsed)) startedAt = parsed;
    }

    const parsedGoal = goalDays.trim() ? Number(goalDays) : undefined;

    onCreate({
      title: title.trim(),
      icon,
      accentColor,
      startedAt,
      goalDays:
        parsedGoal && !Number.isNaN(parsedGoal) && parsedGoal > 0
          ? Math.round(parsedGoal)
          : undefined,
      thresholdMode,
      showOnHomeWhenExceeded,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Новый счётчик</h2>
          <button type="button" className="icon-ghost-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="field-label">
            <span>Название</span>
            <input
              type="text"
              className="text-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Без алкоголя, Без сахара"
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
            <span>Режим порога</span>
            <div className="tracker-mode-pills">
              <button
                type="button"
                className={`tracker-pill-btn ${thresholdMode === 'goal' ? 'active' : ''}`}
                onClick={() => setThresholdMode('goal')}
              >
                Цель (хорошо)
              </button>
              <button
                type="button"
                className={`tracker-pill-btn ${thresholdMode === 'limit' ? 'active' : ''}`}
                onClick={() => setThresholdMode('limit')}
              >
                Лимит (плохо после N дн.)
              </button>
            </div>
          </div>

          <div className="modal-two-col">
            <div className="field-label">
              <span>Начало отсчёта</span>
              <div className="tracker-mode-pills">
                <button
                  type="button"
                  className={`tracker-pill-btn ${startMode === 'now' ? 'active' : ''}`}
                  onClick={() => setStartMode('now')}
                >
                  Сейчас
                </button>
                <button
                  type="button"
                  className={`tracker-pill-btn ${startMode === 'custom' ? 'active' : ''}`}
                  onClick={() => setStartMode('custom')}
                >
                  Выбрать
                </button>
              </div>
            </div>

            <label className="field-label">
              <span>
                {thresholdMode === 'limit'
                  ? 'Лимит (дней)'
                  : 'Цель (дней, необяз.)'}
              </span>
              <input
                type="number"
                min={1}
                className="text-input"
                value={goalDays}
                onChange={(e) => setGoalDays(e.target.value)}
                placeholder={thresholdMode === 'limit' ? '4' : '30'}
              />
            </label>
          </div>

          {thresholdMode === 'limit' && (
            <label className="streak-checkbox-row">
              <input
                type="checkbox"
                checked={showOnHomeWhenExceeded}
                onChange={(e) => setShowOnHomeWhenExceeded(e.target.checked)}
              />
              <span>Выводить на главный экран при превышении лимита</span>
            </label>
          )}

          {startMode === 'custom' && (
            <label className="field-label">
              <span>Дата и время старта</span>
              <input
                type="datetime-local"
                className="text-input"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
              />
            </label>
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
