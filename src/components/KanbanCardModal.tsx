import React, { useState } from 'react';
import { Calendar, Smile, Tag, Trash2, X } from 'lucide-react';
import type {
  KanbanCardItem,
  KanbanColumn,
  KanbanPriority,
} from '../types';
import { NotionBlocksEditor } from './NotionBlocksEditor';

interface KanbanCardModalProps {
  card: KanbanCardItem;
  columns: KanbanColumn[];
  onClose: () => void;
  onSave: (cardId: string, patch: Partial<KanbanCardItem>) => void;
  onMoveColumn: (cardId: string, targetColumnId: string) => void;
  onDelete: (cardId: string) => void;
}

const CARD_COLORS = [
  { id: '', label: 'Без цвета' },
  { id: '#34d399', label: 'Изумрудный' },
  { id: '#60a5fa', label: 'Синий' },
  { id: '#fbbf24', label: 'Янтарный' },
  { id: '#a78bfa', label: 'Фиолетовый' },
  { id: '#f472b6', label: 'Розовый' },
  { id: '#f87171', label: 'Красный' },
];

const TASK_EMOJIS = [
  '🎯',
  '🔥',
  '💡',
  '⚡',
  '📌',
  '✅',
  '📝',
  '🚀',
  '🐛',
  '🎨',
  '🛠️',
  '💎',
  '🔒',
  '📅',
  '📎',
  '✨',
];

const PRIORITIES: { value: KanbanPriority | ''; label: string }[] = [
  { value: '', label: 'Без приоритета' },
  { value: 'low', label: 'Низкий' },
  { value: 'medium', label: 'Средний' },
  { value: 'high', label: 'Высокий' },
];

export const KanbanCardModal: React.FC<KanbanCardModalProps> = ({
  card,
  columns,
  onClose,
  onSave,
  onMoveColumn,
  onDelete,
}) => {
  const [title, setTitle] = useState(card.title);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [tagInput, setTagInput] = useState('');

  const tags = card.tags || [];

  const handleTitleBlur = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== card.title) {
      onSave(card.id, { title: trimmed });
    } else if (!trimmed) {
      setTitle(card.title);
    }
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const t = tagInput.trim();
    if (!t || tags.includes(t)) {
      setTagInput('');
      return;
    }
    onSave(card.id, { tags: [...tags, t] });
    setTagInput('');
  };

  const handleRemoveTag = (tag: string) => {
    onSave(card.id, { tags: tags.filter((t) => t !== tag) });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card kanban-detail-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {card.coverColor && (
          <div
            className="kanban-detail-stripe"
            style={{ backgroundColor: card.coverColor }}
          />
        )}

        <div className="kanban-detail-top-actions">
          <span className="kanban-detail-crumb">Страница задачи</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              className="note-action-btn danger"
              title="Удалить задачу"
              onClick={() => onDelete(card.id)}
            >
              <Trash2 size={15} />
            </button>
            <button type="button" className="icon-ghost-btn" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="notion-title-row kanban-detail-title-row">
          <div className="notion-icon-picker-wrap">
            <button
              type="button"
              className="notion-page-icon-btn kanban-task-icon-btn"
              onClick={() => setEmojiOpen((o) => !o)}
              title="Выбрать эмодзи для задачи"
            >
              {card.icon ? (
                <span className="notion-emoji">{card.icon}</span>
              ) : (
                <Smile size={18} />
              )}
            </button>

            {emojiOpen && (
              <div
                className="notion-emoji-popover kanban-emoji-popover"
                onMouseLeave={() => setEmojiOpen(false)}
              >
                {TASK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    className={`notion-emoji-choice ${
                      card.icon === em ? 'selected' : ''
                    }`}
                    onClick={() => {
                      onSave(card.id, { icon: em });
                      setEmojiOpen(false);
                    }}
                  >
                    {em}
                  </button>
                ))}
                {card.icon && (
                  <button
                    type="button"
                    className="notion-emoji-clear"
                    onClick={() => {
                      onSave(card.id, { icon: undefined });
                      setEmojiOpen(false);
                    }}
                    title="Убрать эмодзи"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            )}
          </div>

          <input
            type="text"
            className="kanban-detail-title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={handleTitleBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            placeholder="Название задачи"
          />
        </div>

        <div className="kanban-detail-props">
          <label className="field-label">
            <span>Колонка</span>
            <select
              className="text-input kanban-select"
              value={card.columnId}
              onChange={(e) => onMoveColumn(card.id, e.target.value)}
            >
              {columns.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.title}
                </option>
              ))}
            </select>
          </label>

          <label className="field-label">
            <span>Приоритет</span>
            <select
              className="text-input kanban-select"
              value={card.priority || ''}
              onChange={(e) =>
                onSave(card.id, {
                  priority: (e.target.value || undefined) as
                    | KanbanPriority
                    | undefined,
                })
              }
            >
              {PRIORITIES.map((p) => (
                <option key={p.label} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field-label">
            <span>Срок</span>
            <div className="kanban-date-wrap">
              <Calendar size={14} className="kanban-date-icon" />
              <input
                type="date"
                className="text-input kanban-date-input"
                value={card.dueDate || ''}
                onChange={(e) =>
                  onSave(card.id, {
                    dueDate: e.target.value || undefined,
                  })
                }
              />
            </div>
          </label>
        </div>

        <div className="kanban-detail-meta-strip">
          <div className="kanban-color-row">
            <span className="kanban-prop-inline-label">Цвет:</span>
            <div className="accent-dots-row">
              {CARD_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  title={c.label}
                  className={`accent-dot-btn ${
                    (card.coverColor || '') === c.id ? 'selected' : ''
                  }`}
                  style={{
                    backgroundColor: c.id || 'var(--bg)',
                    border: c.id
                      ? undefined
                      : '1px dashed var(--border-strong)',
                  }}
                  onClick={() =>
                    onSave(card.id, { coverColor: c.id || undefined })
                  }
                />
              ))}
            </div>
          </div>

          <div className="kanban-tags-editor">
            {tags.map((tag) => (
              <span key={tag} className="kanban-tag-chip">
                <Tag size={11} />
                <span>{tag}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  aria-label={`Удалить тег ${tag}`}
                >
                  <X size={11} />
                </button>
              </span>
            ))}
            <form onSubmit={handleAddTag} className="kanban-inline-add-form">
              <input
                type="text"
                className="text-input kanban-mini-input"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="+ тег и Enter"
              />
            </form>
          </div>
        </div>

        <div className="kanban-detail-divider" />

        <div className="kanban-detail-body-scroll">
          <NotionBlocksEditor
            entityId={card.id}
            blocks={card.blocks}
            fallbackContent={card.description || ''}
            images={card.images}
            showPhotoButton
            compact
            onChangeBlocks={(blocks, plainText) =>
              onSave(card.id, {
                blocks,
                description: plainText.trim() ? plainText : undefined,
              })
            }
            onChangeImages={(images) => onSave(card.id, { images })}
          />
        </div>
      </div>
    </div>
  );
};
