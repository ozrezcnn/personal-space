import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { DeadlineRepeat } from '../types';
import { toDateTimeLocalValue } from '../utils/relativeTime';

interface CreateDeadlineModalProps {
  onClose: () => void;
  onCreate: (data: {
    title: string;
    icon?: string;
    accentColor: string;
    dueAt: number;
    repeat: DeadlineRepeat;
    customDays?: number;
    showOnHomeWhenDue: boolean;
  }) => void;
}

const ACCENTS = ['#60a5fa', '#34d399', '#fbbf24', '#a78bfa', '#f472b6'];
const ICONS = ['🏠', '💳', '🌐', '✈️', '🎂', '🚗', '💊', '📅'];

const USE_CASE_PRESETS: {
  label: string;
  title: string;
  icon: string;
  repeat: DeadlineRepeat;
  daysAhead: number;
  accent: string;
}[] = [
  {
    label: '🏠 Квартира',
    title: 'Плата за квартиру',
    icon: '🏠',
    repeat: 'monthly',
    daysAhead: 5,
    accent: '#60a5fa',
  },
  {
    label: '🌐 Подписка',
    title: 'Оплата интернета',
    icon: '🌐',
    repeat: 'monthly',
    daysAhead: 7,
    accent: '#a78bfa',
  },
  {
    label: '✈️ Отпуск',
    title: 'До отпуска',
    icon: '✈️',
    repeat: 'none',
    daysAhead: 30,
    accent: '#34d399',
  },
  {
    label: '🎂 День рождения',
    title: 'День рождения',
    icon: '🎂',
    repeat: 'yearly',
    daysAhead: 14,
    accent: '#f472b6',
  },
  {
    label: '🚗 Страховка / ТО',
    title: 'ТО и страховка',
    icon: '🚗',
    repeat: 'yearly',
    daysAhead: 30,
    accent: '#fbbf24',
  },
];

const defaultFutureLocal = (daysAhead = 5) => {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(12, 0, 0, 0);
  return toDateTimeLocalValue(d.getTime());
};

export const CreateDeadlineModal: React.FC<CreateDeadlineModalProps> = ({
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState('🏠');
  const [accentColor, setAccentColor] = useState(ACCENTS[0]);
  const [dueInput, setDueInput] = useState(() => defaultFutureLocal(5));
  const [repeat, setRepeat] = useState<DeadlineRepeat>('monthly');
  const [customDays, setCustomDays] = useState('14');
  const [showOnHomeWhenDue, setShowOnHomeWhenDue] = useState(true);

  const applyPreset = (preset: (typeof USE_CASE_PRESETS)[number]) => {
    setTitle(preset.title);
    setIcon(preset.icon);
    setRepeat(preset.repeat);
    setAccentColor(preset.accent);
    setDueInput(defaultFutureLocal(preset.daysAhead));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dueInput) return;
    const parsed = new Date(dueInput).getTime();
    if (Number.isNaN(parsed)) return;

    onCreate({
      title: title.trim(),
      icon,
      accentColor,
      dueAt: parsed,
      repeat,
      customDays:
        repeat === 'custom_days'
          ? Math.max(1, Number(customDays) || 14)
          : undefined,
      showOnHomeWhenDue,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Новое событие / дедлайн</h2>
          <button type="button" className="icon-ghost-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="field-label">
            <span>Быстрые шаблоны</span>
            <div className="deadline-presets-row">
              {USE_CASE_PRESETS.map((p) => (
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
              placeholder="Например: Плата за квартиру, Отпуск"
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
              <span>Дата и время события</span>
              <input
                type="datetime-local"
                className="text-input"
                value={dueInput}
                onChange={(e) => setDueInput(e.target.value)}
              />
            </label>

            <label className="field-label">
              <span>Повторение</span>
              <select
                className="text-input"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value as DeadlineRepeat)}
              >
                <option value="none">Разовое событие</option>
                <option value="weekly">Раз в неделю</option>
                <option value="monthly">Раз в месяц</option>
                <option value="yearly">Раз в год</option>
                <option value="custom_days">Каждые N дней</option>
              </select>
            </label>
          </div>

          {repeat === 'custom_days' && (
            <label className="field-label">
              <span>Интервал (дней)</span>
              <input
                type="number"
                min={1}
                className="text-input"
                value={customDays}
                onChange={(e) => setCustomDays(e.target.value)}
              />
            </label>
          )}

          <label className="streak-checkbox-row">
            <input
              type="checkbox"
              checked={showOnHomeWhenDue}
              onChange={(e) => setShowOnHomeWhenDue(e.target.checked)}
            />
            <span>Выводить на главный экран при наступлении времени</span>
          </label>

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
              disabled={!title.trim() || !dueInput}
            >
              Создать
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
