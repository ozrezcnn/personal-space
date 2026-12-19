import React, { useState } from 'react';
import { X } from 'lucide-react';

interface CreateChartModalProps {
  onClose: () => void;
  onCreate: (data: {
    title: string;
    unit: string;
    goal?: number;
    accentColor: string;
  }) => void;
}

const ACCENTS = ['#34d399', '#60a5fa', '#fbbf24', '#a78bfa', '#f472b6'];

export const CreateChartModal: React.FC<CreateChartModalProps> = ({
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [unit, setUnit] = useState('кг');
  const [goal, setGoal] = useState('');
  const [accentColor, setAccentColor] = useState(ACCENTS[0]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreate({
      title: title.trim(),
      unit: unit.trim() || 'ед.',
      goal: goal.trim() === '' ? undefined : Number(goal),
      accentColor,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Новый чарт</h2>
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
              placeholder="Например: Вес, Талия, Накопления"
              autoFocus
            />
          </label>

          <div className="modal-two-col">
            <label className="field-label">
              <span>Единица измерения</span>
              <input
                type="text"
                className="text-input"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="кг / см / ₽"
              />
            </label>

            <label className="field-label">
              <span>Цель (необязательно)</span>
              <input
                type="number"
                step="any"
                className="text-input"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="76"
              />
            </label>
          </div>

          <div className="field-label">
            <span>Цвет графика</span>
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
