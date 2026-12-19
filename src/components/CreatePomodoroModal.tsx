import React, { useState } from 'react';
import { X } from 'lucide-react';

interface CreatePomodoroModalProps {
  onClose: () => void;
  onCreate: (data: {
    title: string;
    icon?: string;
    accentColor: string;
    focusMinutes: number;
    breakMinutes: number;
  }) => void;
}

const ACCENTS = ['#34d399', '#60a5fa', '#f87171', '#a78bfa', '#f472b6'];
const ICONS = ['🍅', '⏱️', '🧠', '💻', '📚', '⚡', '☕', '🎧'];
const PRESETS = [
  { label: '25 / 5', focus: 25, rest: 5 },
  { label: '50 / 10', focus: 50, rest: 10 },
  { label: '90 / 15', focus: 90, rest: 15 },
];

export const CreatePomodoroModal: React.FC<CreatePomodoroModalProps> = ({
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('Фокус-таймер');
  const [icon, setIcon] = useState('🍅');
  const [accentColor, setAccentColor] = useState(ACCENTS[0]);
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreate({
      title: title.trim(),
      icon,
      accentColor,
      focusMinutes: Math.max(1, focusMinutes || 25),
      breakMinutes: Math.max(1, breakMinutes || 5),
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Новый фокус-таймер</h2>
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
              placeholder="Например: Глубокая работа, Учёба"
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
            <span>Пресеты (Работа / Отдых)</span>
            <div className="tracker-mode-pills">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={`tracker-pill-btn ${
                    focusMinutes === p.focus && breakMinutes === p.rest
                      ? 'active'
                      : ''
                  }`}
                  onClick={() => {
                    setFocusMinutes(p.focus);
                    setBreakMinutes(p.rest);
                  }}
                >
                  {p.label} мин
                </button>
              ))}
            </div>
          </div>

          <div className="modal-two-col">
            <label className="field-label">
              <span>Цель работы (мин)</span>
              <input
                type="number"
                min={1}
                max={240}
                className="text-input"
                value={focusMinutes}
                onChange={(e) => setFocusMinutes(Number(e.target.value))}
              />
            </label>

            <label className="field-label">
              <span>Отдых (мин)</span>
              <input
                type="number"
                min={1}
                max={120}
                className="text-input"
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(Number(e.target.value))}
              />
            </label>
          </div>

          <div className="field-label">
            <span>Акцентный цвет работы</span>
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
