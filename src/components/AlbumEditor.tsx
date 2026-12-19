import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Calendar, Home, ImagePlus, Trash2, X } from 'lucide-react';
import type { AlbumNode, AlbumPhoto } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { storeEncryptedImage, useResolvedImage } from '../utils/blobStore';

const ResolvedPhotoImg: React.FC<{
  src: string;
  alt: string;
  className?: string;
  onClick?: () => void;
}> = ({ src, alt, className, onClick }) => {
  const resolved = useResolvedImage(src);
  return resolved ? (
    <img src={resolved} alt={alt} className={className} onClick={onClick} />
  ) : null;
};

interface AlbumEditorProps {
  album: AlbumNode;
  onUpdate: (
    id: string,
    patch: Partial<Pick<AlbumNode, 'title' | 'photos'>>
  ) => void;
  onTogglePinToHome?: (id: string) => void;
  onDelete: (id: string) => void;
  onBack: () => void;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

const formatLongDate = (isoDate: string) => {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
};

export const AlbumEditor: React.FC<AlbumEditorProps> = ({
  album,
  onUpdate,
  onTogglePinToHome,
  onDelete,
  onBack,
}) => {
  const [date, setDate] = useState(todayIso());
  const [caption, setCaption] = useState('');
  const [confirmPhotoId, setConfirmPhotoId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<AlbumPhoto | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const groupedByDate = useMemo(() => {
    const groups: Record<string, AlbumPhoto[]> = {};
    for (const photo of album.photos) {
      if (!groups[photo.date]) groups[photo.date] = [];
      groups[photo.date].push(photo);
    }
    return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a));
  }, [album.photos]);

  const appendPhotoFile = async (file: File) => {
    const ref = await storeEncryptedImage(file);
    const newPhoto: AlbumPhoto = {
      id: `ph-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      date: date || todayIso(),
      dataUrl: ref,
      caption: caption.trim() || undefined,
    };
    onUpdate(album.id, {
      photos: [...album.photos, newPhoto],
    });
    setCaption('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach(appendPhotoFile);
    e.target.value = '';
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          appendPhotoFile(file);
        }
      }
    }
  };

  const handleConfirmDeletePhoto = () => {
    if (!confirmPhotoId) return;
    onUpdate(album.id, {
      photos: album.photos.filter((p) => p.id !== confirmPhotoId),
    });
    setConfirmPhotoId(null);
  };

  return (
    <div className="chart-editor-container" onPaste={handlePaste}>
      <div className="editor-toolbar">
        <button type="button" className="ghost-btn" onClick={onBack}>
          <ArrowLeft size={16} />
          <span>Назад к плиткам</span>
        </button>

        <div className="editor-status">
          {album.parentId !== null && onTogglePinToHome && (
            <button
              type="button"
              className={`ghost-btn ${album.pinnedToHome ? 'is-pinned-home' : ''}`}
              onClick={() => onTogglePinToHome(album.id)}
              title={
                album.pinnedToHome
                  ? 'Убрать с главного экрана'
                  : 'Закрепить на главном экране'
              }
            >
              <Home size={15} />
              <span>
                {album.pinnedToHome ? 'На главном экране' : 'На главный экран'}
              </span>
            </button>
          )}
          <button
            type="button"
            className="ghost-btn danger"
            onClick={() => onDelete(album.id)}
          >
            <Trash2 size={15} />
            <span>Удалить альбом</span>
          </button>
        </div>
      </div>

      <div className="chart-sheet">
        <div className="chart-header-inputs">
          <input
            type="text"
            className="editor-title-input"
            value={album.title}
            onChange={(e) => onUpdate(album.id, { title: e.target.value })}
            placeholder="Название альбома..."
          />
          <span className="page-subtitle">
            {album.photos.length} фото · Ctrl + V для вставки
          </span>
        </div>

        <div className="album-upload-bar">
          <input
            type="date"
            className="text-input"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <input
            type="text"
            className="text-input"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Подпись к фото (необязательно)"
          />
          <button
            type="button"
            className="primary-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus size={16} />
            <span>Добавить фото</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={handleFileChange}
          />
        </div>

        {groupedByDate.length === 0 ? (
          <div className="chart-empty-canvas">
            В альбоме пока нет фотографий. Выберите дату и добавьте фото кнопкой
            выше или вставьте через Ctrl + V.
          </div>
        ) : (
          <div className="album-dates-list">
            {groupedByDate.map(([dateKey, photos]) => (
              <section key={dateKey} className="album-date-group">
                <div className="album-date-heading">
                  <Calendar size={14} />
                  <span>{formatLongDate(dateKey)}</span>
                </div>

                <div className="album-photos-grid">
                  {photos.map((photo) => (
                    <div key={photo.id} className="album-photo-card">
                      <ResolvedPhotoImg
                        src={photo.dataUrl}
                        alt={photo.caption || dateKey}
                        onClick={() => setLightboxPhoto(photo)}
                      />
                      <button
                        type="button"
                        className="note-image-delete"
                        title="Удалить фото"
                        onClick={() => setConfirmPhotoId(photo.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                      {photo.caption && (
                        <div className="album-photo-caption">{photo.caption}</div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {confirmPhotoId && (
        <ConfirmModal
          title="Удалить фото?"
          message="Фотография будет удалена из альбома."
          onConfirm={handleConfirmDeletePhoto}
          onCancel={() => setConfirmPhotoId(null)}
        />
      )}

      {lightboxPhoto && (
        <div
          className="modal-backdrop"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="lightbox-wrap"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="lightbox-close"
              onClick={() => setLightboxPhoto(null)}
            >
              <X size={18} />
            </button>
            <ResolvedPhotoImg
              src={lightboxPhoto.dataUrl}
              alt={lightboxPhoto.caption || lightboxPhoto.date}
              className="lightbox-img"
            />
            <div className="lightbox-meta">
              <strong>{formatLongDate(lightboxPhoto.date)}</strong>
              {lightboxPhoto.caption && <span>{lightboxPhoto.caption}</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
