import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Home,
  Image as ImageIcon,
  ImagePlus,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import type { NoteNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import { NotionBlocksEditor } from './NotionBlocksEditor';

interface NoteEditorProps {
  note: NoteNode;
  onUpdate: (
    id: string,
    patch: Partial<
      Pick<NoteNode, 'title' | 'content' | 'icon' | 'blocks' | 'images'>
    >
  ) => void;
  onEditCover?: (note: NoteNode) => void;
  onTogglePinToHome?: (id: string) => void;
  onDelete: (id: string) => void;
  onBack: () => void;
}

const EMOJI_OPTIONS = ['📝', '🎯', '💪', '💡', '📊', '🔥', '📚', '✅', '🔐', '✨'];

export const NoteEditor: React.FC<NoteEditorProps> = ({
  note,
  onUpdate,
  onEditCover,
  onTogglePinToHome,
  onDelete,
  onBack,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const resolvedCover = useResolvedImage(note.coverImage);

  return (
    <div className="editor-container">
      <div className="editor-toolbar">
        <button type="button" className="ghost-btn" onClick={onBack}>
          <ArrowLeft size={16} />
          <span>Назад к плиткам</span>
        </button>

        <div className="editor-status">
          <span className="saved-badge">
            <Check size={13} />
            Сохранено локально
          </span>
          {note.parentId !== null && onTogglePinToHome && (
            <button
              type="button"
              className={`ghost-btn ${note.pinnedToHome ? 'is-pinned-home' : ''}`}
              onClick={() => onTogglePinToHome(note.id)}
              title={
                note.pinnedToHome
                  ? 'Убрать с главного экрана'
                  : 'Закрепить на главном экране'
              }
            >
              <Home size={15} />
              <span>{note.pinnedToHome ? 'На главной' : 'На главную'}</span>
            </button>
          )}
          {onEditCover && (
            <button
              type="button"
              className="ghost-btn"
              onClick={() => onEditCover(note)}
              title="Обложка заметки"
            >
              <ImageIcon size={15} />
              <span>Обложка</span>
            </button>
          )}
          <button
            type="button"
            className="ghost-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Добавить фото (или Ctrl+V)"
          >
            <ImagePlus size={15} />
            <span>Фото</span>
          </button>
          <button
            type="button"
            className="ghost-btn danger"
            onClick={() => onDelete(note.id)}
            title="Удалить заметку"
          >
            <Trash2 size={15} />
            <span>Удалить</span>
          </button>
        </div>
      </div>

      <div className="editor-sheet notion-sheet">
        {resolvedCover && (
          <div className="notion-cover-banner">
            <img src={resolvedCover} alt="" />
          </div>
        )}

        <div className="notion-title-row">
          <div className="notion-icon-picker-wrap">
            <button
              type="button"
              className="notion-page-icon-btn"
              onClick={() => setEmojiOpen((o) => !o)}
              title="Выбрать иконку страницы"
            >
              {note.icon ? (
                <span className="notion-emoji">{note.icon}</span>
              ) : (
                <Smile size={20} />
              )}
            </button>

            {emojiOpen && (
              <div className="notion-emoji-popover">
                {EMOJI_OPTIONS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    className="notion-emoji-choice"
                    onClick={() => {
                      onUpdate(note.id, { icon: em });
                      setEmojiOpen(false);
                    }}
                  >
                    {em}
                  </button>
                ))}
                {note.icon && (
                  <button
                    type="button"
                    className="notion-emoji-clear"
                    onClick={() => {
                      onUpdate(note.id, { icon: undefined });
                      setEmojiOpen(false);
                    }}
                    title="Убрать иконку"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            )}
          </div>

          <input
            type="text"
            className="editor-title-input notion-title-input"
            value={note.title}
            onChange={(e) => onUpdate(note.id, { title: e.target.value })}
            placeholder="Название страницы..."
          />
        </div>

        <NotionBlocksEditor
          entityId={note.id}
          blocks={note.blocks}
          fallbackContent={note.content}
          images={note.images}
          fileInputRef={fileInputRef}
          onChangeBlocks={(blocks, content) =>
            onUpdate(note.id, { blocks, content })
          }
          onChangeImages={(images) => onUpdate(note.id, { images })}
        />
      </div>
    </div>
  );
};
