import React from 'react';
import { FileText, Home, Image as ImageIcon, Pin, Trash2, Zap } from 'lucide-react';
import type { NoteNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';

interface NoteCardProps {
  note: NoteNode;
  pathLabel?: string;
  isDragging?: boolean;
  isDragOver?: boolean;
  onOpen: (id: string) => void;
  onEditCover: (note: NoteNode) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onDelete: (id: string) => void;
  onDragStart?: (e: React.DragEvent, id: string) => void;
  onDragOver?: (e: React.DragEvent, id: string) => void;
  onDrop?: (e: React.DragEvent, id: string) => void;
  onDragEnd?: () => void;
}

const formatShortDate = (timestamp: number) => {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(timestamp));
};

export const NoteCard: React.FC<NoteCardProps> = ({
  note,
  pathLabel,
  isDragging,
  isDragOver,
  onOpen,
  onEditCover,
  onTogglePin,
  onTogglePinToHome,
  onDelete,
}) => {
  const resolvedCover = useResolvedImage(note.coverImage);
  const preview = note.content.trim() || 'Пустая заметка...';
  const hasBg = Boolean(resolvedCover);

  return (
    <div
      className={`note-card ${note.isQuickNote ? 'is-quick-note' : ''} ${
        hasBg ? 'has-bg' : ''
      } ${isDragging ? 'is-dragging' : ''} ${isDragOver ? 'is-drag-over' : ''}`}
      onClick={() => onOpen(note.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(note.id);
        }
      }}
    >
      {resolvedCover && (
        <>
          <img
            src={resolvedCover}
            alt=""
            className="note-card-bg-img"
            aria-hidden="true"
          />
          <div className="note-card-bg-scrim" aria-hidden="true" />
        </>
      )}

      <div className="note-card-inner">
        {note.isQuickNote && (
          <div className="quick-note-badge">
            <Zap size={11} />
            <span>Быстрая заметка</span>
          </div>
        )}
        {pathLabel && <div className="note-card-category">{pathLabel}</div>}
        <div className="note-card-header">
          <div className="note-card-icon">
            {note.icon ? (
              <span className="note-card-emoji">{note.icon}</span>
            ) : (
              <FileText size={16} strokeWidth={1.75} />
            )}
          </div>
          <h3 className="note-card-title">{note.title || 'Без названия'}</h3>

          <div
            className="note-card-actions"
            onClick={(e) => e.stopPropagation()}
          >
            {note.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`note-action-btn ${note.pinnedToHome ? 'pinned' : ''}`}
                title={
                  note.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(note.id)}
              >
                <Home size={13} />
              </button>
            )}
            <button
              type="button"
              className={`note-action-btn ${note.pinned ? 'pinned' : ''}`}
              title={note.pinned ? 'Открепить' : 'Закрепить'}
              onClick={() => onTogglePin(note.id)}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn"
              title="Фон заметки"
              onClick={() => onEditCover(note)}
            >
              <ImageIcon size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn danger"
              title="Удалить заметку"
              onClick={() => onDelete(note.id)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <p className="note-card-preview">{preview}</p>

        <div className="note-card-footer">
          <span>
            {formatShortDate(note.updatedAt)}
            {note.images && note.images.length > 0
              ? ` · ${note.images.length} фото`
              : ''}
          </span>
        </div>
      </div>
    </div>
  );
};
