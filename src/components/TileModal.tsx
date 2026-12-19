import React, { useEffect, useState, useRef } from 'react';
import { X, Upload } from 'lucide-react';
import { COVER_PRESETS } from '../data/initialData';
import type { TileNode } from '../types';
import { storeEncryptedImage, useResolvedImage } from '../utils/blobStore';

interface TileModalProps {
  initialTile?: TileNode | null;
  onClose: () => void;
  onSave: (data: { title: string; coverImage?: string; accentColor?: string }) => void;
}

export const TileModal: React.FC<TileModalProps> = ({
  initialTile,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(initialTile?.title ?? '');
  const [coverImage, setCoverImage] = useState<string | undefined>(
    initialTile?.coverImage ?? COVER_PRESETS[0].image
  );
  const [accentColor, setAccentColor] = useState<string | undefined>(
    initialTile?.accentColor ?? COVER_PRESETS[0].accent
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const resolvedPreview = useResolvedImage(coverImage);

  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            const ref = await storeEncryptedImage(file);
            setCoverImage(ref);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ref = await storeEncryptedImage(file);
    setCoverImage(ref);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onSave({ title: trimmed, coverImage, accentColor });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{initialTile ? 'Редактировать плитку' : 'Новая плитка'}</h2>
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
              placeholder="Например: Похудение"
              autoFocus
            />
          </label>

          <div className="field-label">
            <span>Обложка (можно вставить через Ctrl + V)</span>
            <div className="cover-grid">
              {COVER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`cover-preset-btn ${
                    coverImage === preset.image ? 'selected' : ''
                  }`}
                  onClick={() => {
                    setCoverImage(preset.image);
                    setAccentColor(preset.accent);
                  }}
                  title={preset.label}
                >
                  <img src={preset.image} alt={preset.label} />
                </button>
              ))}
              <button
                type="button"
                className="cover-upload-btn"
                onClick={() => fileInputRef.current?.click()}
                title="Загрузить свою картинку"
              >
                <Upload size={16} />
                <span>Своя</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleFileChange}
              />
            </div>
          </div>

          {resolvedPreview && (
            <div className="cover-preview-box">
              <img src={resolvedPreview} alt="Превью обложки" />
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              Отмена
            </button>
            <button
              type="submit"
              className="primary-btn"
              disabled={!title.trim()}
            >
              {initialTile ? 'Сохранить' : 'Создать'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
