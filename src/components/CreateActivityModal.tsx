import React, { useState } from 'react';
import { X } from 'lucide-react';

interface CreateActivityModalProps {
  onClose: () => void;
  onCreate: (data: {
    title: string;
    icon?: string;
    accentColor: string;
  }) => void;
}

const ACCENTS = ['#f87171', '#fb923c', '#a78bfa', '#60a5fa', '#34d399'];
const ICONS = ['🕳️', '📱', '📺', '🎮', '💬', '🌐', '⏳', '🔥'];

export const CreateActivityModal: React.FC<CreateActivityModalProps> = ({
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState('🕳️');
  const [accentColor, setAccentColor] = useState(ACCENTS[0]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim() || 'Трекинг активности';
    onCreate({
      title: trimmed,
      icon,
      accentColor,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Новый трекер приложений</h2>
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
              placeholder="Например: Думскроллинг, YouTube, Игры"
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
            <button type="submit" className="primary-btn">
              Создать и выбрать окна
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
