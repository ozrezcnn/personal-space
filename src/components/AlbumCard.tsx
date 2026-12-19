import React from 'react';
import { Home, Images, Pin, Trash2 } from 'lucide-react';
import type { AlbumNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';

const ResolvedThumb: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const resolved = useResolvedImage(src);
  return resolved ? <img src={resolved} alt={alt} /> : null;
};

interface AlbumCardProps {
  album: AlbumNode;
  pathLabel?: string;
  isDragging?: boolean;
  isDragOver?: boolean;
  onOpen: (id: string) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onDelete: (id: string) => void;
  onDragStart?: (e: React.DragEvent, id: string) => void;
  onDragOver?: (e: React.DragEvent, id: string) => void;
  onDrop?: (e: React.DragEvent, id: string) => void;
  onDragEnd?: () => void;
}

export const AlbumCard: React.FC<AlbumCardProps> = ({
  album,
  pathLabel,
  isDragging,
  isDragOver,
  onOpen,
  onTogglePin,
  onTogglePinToHome,
  onDelete,
}) => {
  const sortedPhotos = [...album.photos].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  const previewPhotos = sortedPhotos.slice(0, 3);

  return (
    <div
      className={`album-card ${isDragging ? 'is-dragging' : ''} ${
        isDragOver ? 'is-drag-over' : ''
      }`}
      onClick={() => onOpen(album.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(album.id);
        }
      }}
    >
      {pathLabel && <div className="note-card-category">{pathLabel}</div>}

      <div className="note-card-header">
        <div className="note-card-icon">
          <Images size={16} strokeWidth={1.85} />
        </div>
        <h3 className="note-card-title">{album.title || 'Без названия'}</h3>

        <div className="note-card-actions" onClick={(e) => e.stopPropagation()}>
          {album.parentId !== null && onTogglePinToHome && (
            <button
              type="button"
              className={`note-action-btn ${album.pinnedToHome ? 'pinned' : ''}`}
              title={
                album.pinnedToHome
                  ? 'Убрать с главного экрана'
                  : 'Закрепить на главном экране'
              }
              onClick={() => onTogglePinToHome(album.id)}
            >
              <Home size={13} />
            </button>
          )}
          <button
            type="button"
            className={`note-action-btn ${album.pinned ? 'pinned' : ''}`}
            title={album.pinned ? 'Открепить' : 'Закрепить'}
            onClick={() => onTogglePin(album.id)}
          >
            <Pin size={13} />
          </button>
          <button
            type="button"
            className="note-action-btn danger"
            title="Удалить альбом"
            onClick={() => onDelete(album.id)}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {previewPhotos.length > 0 ? (
        <div className="album-thumbs-row">
          {previewPhotos.map((ph) => (
            <div key={ph.id} className="album-thumb">
              <ResolvedThumb src={ph.dataUrl} alt={ph.caption || ph.date} />
            </div>
          ))}
        </div>
      ) : (
        <div className="album-empty-hint">Нет фотографий</div>
      )}

      <div className="note-card-footer">
        <span>{album.photos.length} фото</span>
      </div>
    </div>
  );
};
