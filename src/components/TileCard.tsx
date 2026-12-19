import React from 'react';
import { AlertCircle, Folder, Home, Pencil, Pin, Trash2 } from 'lucide-react';
import type { TileNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';

export interface TileRunningTimerInfo {
  color: string;
  mode: 'focus' | 'break';
  title: string;
  count: number;
}

export interface TileOverdueInfo {
  count: number;
  title: string;
}

interface TileCardProps {
  tile: TileNode;
  subTilesCount: number;
  notesCount: number;
  chartsCount: number;
  runningTimer?: TileRunningTimerInfo;
  overdueDeadlines?: TileOverdueInfo;
  pathLabel?: string;
  isDragging?: boolean;
  isDragOver?: boolean;
  onOpen: (id: string) => void;
  onEdit: (tile: TileNode) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onDelete: (id: string) => void;
  onDragStart?: (e: React.DragEvent, id: string) => void;
  onDragOver?: (e: React.DragEvent, id: string) => void;
  onDrop?: (e: React.DragEvent, id: string) => void;
  onDragEnd?: () => void;
}

export const TileCard: React.FC<TileCardProps> = ({
  tile,
  subTilesCount,
  notesCount,
  chartsCount,
  runningTimer,
  overdueDeadlines,
  pathLabel,
  isDragging,
  isDragOver,
  onOpen,
  onEdit,
  onTogglePin,
  onTogglePinToHome,
  onDelete,
}) => {
  const resolvedCover = useResolvedImage(tile.coverImage);
  const parts: string[] = [];
  if (subTilesCount > 0) parts.push(`${subTilesCount} плит.`);
  if (chartsCount > 0) parts.push(`${chartsCount} чарт.`);
  if (notesCount > 0) parts.push(`${notesCount} замет.`);
  const metaText = parts.length > 0 ? parts.join(' · ') : 'Пусто';

  return (
    <div
      className={`tile-card ${isDragging ? 'is-dragging' : ''} ${
        isDragOver ? 'is-drag-over' : ''
      } ${overdueDeadlines ? 'has-overdue' : ''}`}
      onClick={() => onOpen(tile.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(tile.id);
        }
      }}
    >
      <div className="tile-cover">
        {resolvedCover ? (
          <img src={resolvedCover} alt={tile.title} className="tile-cover-img" />
        ) : (
          <div className="tile-cover-placeholder">
            <Folder size={28} strokeWidth={1.5} />
          </div>
        )}

        {tile.pinned && (
          <div className="pin-badge" title="Закреплено">
            <Pin size={12} />
          </div>
        )}

        {runningTimer && (
          <div
            className="tile-running-badge"
            style={{
              borderColor: `${runningTimer.color}66`,
              color: runningTimer.color,
            }}
            title={
              runningTimer.count > 1
                ? `Запущено таймеров: ${runningTimer.count}`
                : `${runningTimer.mode === 'break' ? 'Перерыв' : 'В работе'}: ${runningTimer.title}`
            }
          >
            <span
              className="tile-running-dot"
              style={{ backgroundColor: runningTimer.color }}
            />
            <span>
              {runningTimer.mode === 'break' ? 'Перерыв' : 'В работе'}
              {runningTimer.count > 1 ? ` · ${runningTimer.count}` : ''}
            </span>
          </div>
        )}

        {overdueDeadlines && (
          <div
            className="tile-overdue-badge"
            title={
              overdueDeadlines.count > 1
                ? `Просрочено дедлайнов: ${overdueDeadlines.count}`
                : `Просрочено: ${overdueDeadlines.title}`
            }
          >
            <AlertCircle size={12} />
            <span>
              Просрочено
              {overdueDeadlines.count > 1 ? ` · ${overdueDeadlines.count}` : ''}
            </span>
          </div>
        )}

        <div className="tile-actions" onClick={(e) => e.stopPropagation()}>
          {tile.parentId !== null && onTogglePinToHome && (
            <button
              type="button"
              className={`tile-action-btn ${tile.pinnedToHome ? 'pinned' : ''}`}
              title={
                tile.pinnedToHome
                  ? 'Убрать с главного экрана'
                  : 'Закрепить на главном экране'
              }
              onClick={() => onTogglePinToHome(tile.id)}
            >
              <Home size={13} />
            </button>
          )}
          <button
            type="button"
            className={`tile-action-btn ${tile.pinned ? 'pinned' : ''}`}
            title={tile.pinned ? 'Открепить' : 'Закрепить'}
            onClick={() => onTogglePin(tile.id)}
          >
            <Pin size={14} />
          </button>
          <button
            type="button"
            className="tile-action-btn"
            title="Редактировать плитку"
            onClick={() => onEdit(tile)}
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            className="tile-action-btn danger"
            title="Удалить плитку"
            onClick={() => onDelete(tile.id)}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      <div className="tile-body">
        <div className="tile-title-row">
          <span
            className="tile-dot"
            style={{ backgroundColor: tile.accentColor || 'var(--accent)' }}
          />
          <h3 className="tile-title">{tile.title}</h3>
        </div>
        <span className="tile-meta">{metaText}</span>
        {pathLabel && <span className="card-path-label">{pathLabel}</span>}
      </div>
    </div>
  );
};
