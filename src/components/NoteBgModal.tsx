import React, { useEffect, useRef, useState } from 'react';
import { Upload, X, Ban } from 'lucide-react';
import { COVER_PRESETS } from '../data/initialData';
import type {
  ActivityNode,
  BoardNode,
  CounterNode,
  DeadlineNode,
  NoteNode,
  PomodoroNode,
  ReminderNode,
  StreakNode,
  TimerNode,
  TrackerNode,
} from '../types';
import { storeEncryptedImage, useResolvedImage } from '../utils/blobStore';

interface NoteBgModalProps {
  note:
    | NoteNode
    | TrackerNode
    | StreakNode
    | BoardNode
    | PomodoroNode
    | DeadlineNode
    | ActivityNode
    | TimerNode
    | ReminderNode
    | CounterNode;
  onClose: () => void;
  onSave: (coverImage?: string) => void;
}

export const NoteBgModal: React.FC<NoteBgModalProps> = ({
  note,
  onClose,
  onSave,
}) => {
  const [coverImage, setCoverImage] = useState<string | undefined>(
    note.coverImage
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const resolvedCover = useResolvedImage(coverImage);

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

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            {note.type === 'note' ? 'Фон заметки' : 'Фон виджета'} «
            {note.title || 'Без названия'}»
          </h2>
          <button type="button" className="icon-ghost-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-form">
          <div className="field-label">
            <span>Выберите фон, загрузите файл или вставьте (Ctrl + V)</span>
            <div className="cover-grid">
              <button
                type="button"
                className={`cover-upload-btn ${!coverImage ? 'selected' : ''}`}
                onClick={() => setCoverImage(undefined)}
                title="Без фона"
              >
                <Ban size={15} />
                <span>Нет</span>
              </button>

              {COVER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`cover-preset-btn ${
                    coverImage === preset.image ? 'selected' : ''
                  }`}
                  onClick={() => setCoverImage(preset.image)}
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
                <Upload size={15} />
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

          <div className="note-bg-preview">
            {resolvedCover && (
              <>
                <img src={resolvedCover} alt="" className="note-card-bg-img" />
                <div className="note-card-bg-scrim" />
              </>
            )}
            <div className="note-bg-preview-text">
              <strong>{note.title || 'Без названия'}</strong>
              <span>
                {note.type === 'note'
                  ? (note.content ?? '').slice(0, 72) || 'Текст заметки...'
                  : note.type === 'tracker'
                    ? `Отметок: ${note.entries?.length ?? 0}`
                    : note.type === 'board'
                      ? `Колонок: ${note.columns?.length ?? 0} · Задач: ${note.cards?.length ?? 0}`
                      : note.type === 'pomodoro'
                        ? `Таймер ${note.focusMinutes} / ${note.breakMinutes} мин`
                        : note.type === 'deadline'
                          ? 'Обратный отсчёт до события'
                          : note.type === 'timer'
                            ? note.mode === 'countdown'
                              ? 'Таймер обратного отсчёта'
                              : 'Секундомер'
                            : note.type === 'reminder'
                              ? `Напоминание каждые ${note.intervalMinutes} мин`
                              : note.type === 'counter'
                                ? `Дневной счётчик (+${note.step}${note.unit ? ` ${note.unit}` : ''})`
                                : 'Счётчик времени без срывов'}
              </span>
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              Отмена
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={() => onSave(coverImage)}
            >
              Применить
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
