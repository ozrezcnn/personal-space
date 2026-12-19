import React from 'react';
import {
  Columns3,
  Home,
  Image as ImageIcon,
  Pin,
  Trash2,
} from 'lucide-react';
import type { BoardNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import { pluralWithCount } from '../utils/plural';

interface BoardCardProps {
  board: BoardNode;
  pathLabel?: string;
  onOpen: (id: string) => void;
  onEditCover: (board: BoardNode) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onDelete: (id: string) => void;
}

export const BoardCard: React.FC<BoardCardProps> = ({
  board,
  pathLabel,
  onOpen,
  onEditCover,
  onTogglePin,
  onTogglePinToHome,
  onDelete,
}) => {
  const resolvedCover = useResolvedImage(board.coverImage);
  const hasBg = Boolean(resolvedCover);
  const totalCards = board.cards.length;
  const color = board.accentColor || 'var(--accent)';

  const columnCounts = board.columns.map((col) => ({
    ...col,
    count: board.cards.filter((c) => c.columnId === col.id).length,
  }));

  return (
    <div
      className={`tracker-card board-card ${hasBg ? 'has-bg' : ''}`}
      onClick={() => onOpen(board.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(board.id);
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
        {pathLabel && <div className="note-card-category">{pathLabel}</div>}

        <div className="note-card-header">
          <div className="note-card-icon" style={{ color }}>
            {board.icon ? (
              <span className="note-card-emoji">{board.icon}</span>
            ) : (
              <Columns3 size={16} strokeWidth={1.9} />
            )}
          </div>
          <h3 className="note-card-title">{board.title || 'Канбан-доска'}</h3>

          <div
            className="note-card-actions"
            onClick={(e) => e.stopPropagation()}
          >
            {board.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`note-action-btn ${board.pinnedToHome ? 'pinned' : ''}`}
                title={
                  board.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(board.id)}
              >
                <Home size={13} />
              </button>
            )}
            <button
              type="button"
              className={`note-action-btn ${board.pinned ? 'pinned' : ''}`}
              title={board.pinned ? 'Открепить' : 'Закрепить'}
              onClick={() => onTogglePin(board.id)}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn"
              title="Фон доски"
              onClick={() => onEditCover(board)}
            >
              <ImageIcon size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn danger"
              title="Удалить доску"
              onClick={() => onDelete(board.id)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="board-card-columns">
          {columnCounts.slice(0, 4).map((col) => (
            <div key={col.id} className="board-card-col-pill">
              <span
                className="board-col-dot"
                style={{ backgroundColor: col.color }}
              />
              <span className="board-col-name">{col.title}</span>
              <span className="board-col-count">{col.count}</span>
            </div>
          ))}
          {columnCounts.length > 4 && (
            <span className="board-col-more">+{columnCounts.length - 4}</span>
          )}
        </div>

        <div className="board-card-progress" aria-hidden="true">
          {totalCards > 0 ? (
            columnCounts.map((col) =>
              col.count > 0 ? (
                <div
                  key={col.id}
                  className="board-progress-seg"
                  style={{
                    width: `${(col.count / totalCards) * 100}%`,
                    backgroundColor: col.color,
                  }}
                />
              ) : null
            )
          ) : (
            <div className="board-progress-empty" />
          )}
        </div>

        <div className="tracker-card-footer">
          <span className="tracker-footer-stat">
            <Columns3 size={12} />
            <span>{pluralWithCount(board.columns.length, ['колонка', 'колонки', 'колонок'])}</span>
          </span>
          <span className="tracker-footer-interval">
            {totalCards > 0
              ? pluralWithCount(totalCards, ['задача', 'задачи', 'задач'])
              : 'Пустая доска'}
          </span>
        </div>
      </div>
    </div>
  );
};
