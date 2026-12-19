import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Code2,
  Copy,
  GripVertical,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Lightbulb,
  List,
  ListOrdered,
  Minus,
  Plus,
  Quote,
  SquareCheck,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type { NoteBlock, NoteBlockType, NoteImage } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { storeEncryptedImage, useResolvedImage } from '../utils/blobStore';

export const ResolvedNoteImg: React.FC<{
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

interface BlockCommand {
  type: NoteBlockType;
  label: string;
  hint: string;
  icon: React.ReactNode;
}

const BLOCK_COMMANDS: BlockCommand[] = [
  { type: 'paragraph', label: 'Текст', hint: 'Обычный абзац', icon: <Type size={15} /> },
  { type: 'h1', label: 'Заголовок 1', hint: '# Крупный', icon: <Heading1 size={15} /> },
  { type: 'h2', label: 'Заголовок 2', hint: '## Средний', icon: <Heading2 size={15} /> },
  { type: 'h3', label: 'Заголовок 3', hint: '### Малый', icon: <Heading3 size={15} /> },
  { type: 'todo', label: 'Чек-лист', hint: '[] Задача', icon: <SquareCheck size={15} /> },
  { type: 'bullet', label: 'Список', hint: '- Пункт', icon: <List size={15} /> },
  { type: 'numbered', label: 'Нумерованный', hint: '1. Пункт', icon: <ListOrdered size={15} /> },
  { type: 'quote', label: 'Цитата', hint: '> Текст', icon: <Quote size={15} /> },
  { type: 'callout', label: 'Выноска', hint: 'Важный блок', icon: <Lightbulb size={15} /> },
  { type: 'code', label: 'Код', hint: '``` Блок кода', icon: <Code2 size={15} /> },
  { type: 'divider', label: 'Разделитель', hint: '--- Линия', icon: <Minus size={15} /> },
];

const createBlockId = () =>
  `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const parseContentToBlocks = (content: string): NoteBlock[] => {
  if (!content.trim()) {
    return [{ id: createBlockId(), type: 'paragraph', text: '' }];
  }
  return content.split('\n').map((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('### ')) {
      return { id: createBlockId(), type: 'h3', text: trimmed.slice(4) };
    }
    if (trimmed.startsWith('## ')) {
      return { id: createBlockId(), type: 'h2', text: trimmed.slice(3) };
    }
    if (trimmed.startsWith('# ')) {
      return { id: createBlockId(), type: 'h1', text: trimmed.slice(2) };
    }
    if (trimmed.startsWith('- [x] ') || trimmed.startsWith('[x] ')) {
      return {
        id: createBlockId(),
        type: 'todo',
        text: trimmed.replace(/^(-\s*)?\[x\]\s*/i, ''),
        checked: true,
      };
    }
    if (trimmed.startsWith('- [ ] ') || trimmed.startsWith('[ ] ')) {
      return {
        id: createBlockId(),
        type: 'todo',
        text: trimmed.replace(/^(-\s*)?\[\s?\]\s*/i, ''),
        checked: false,
      };
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      return { id: createBlockId(), type: 'bullet', text: trimmed.slice(2) };
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      return {
        id: createBlockId(),
        type: 'numbered',
        text: trimmed.replace(/^\d+\.\s+/, ''),
      };
    }
    if (trimmed.startsWith('> ')) {
      return { id: createBlockId(), type: 'quote', text: trimmed.slice(2) };
    }
    if (trimmed === '---') {
      return { id: createBlockId(), type: 'divider', text: '' };
    }
    return { id: createBlockId(), type: 'paragraph', text: line };
  });
};

const blocksToPlainText = (blocks: NoteBlock[]): string =>
  blocks
    .map((b) => {
      if (b.type === 'divider') return '---';
      return b.text;
    })
    .filter((t, idx, arr) => t !== '' || idx < arr.length - 1)
    .join('\n');

interface NotionBlocksEditorProps {
  entityId: string;
  blocks?: NoteBlock[];
  fallbackContent?: string;
  images?: NoteImage[];
  onChangeBlocks: (blocks: NoteBlock[], plainText: string) => void;
  onChangeImages: (images: NoteImage[]) => void;
  fileInputRef?: React.RefObject<HTMLInputElement | null>;
  showPhotoButton?: boolean;
  compact?: boolean;
}

export const NotionBlocksEditor: React.FC<NotionBlocksEditorProps> = ({
  entityId,
  blocks: propBlocks,
  fallbackContent = '',
  images: propImages,
  onChangeBlocks,
  onChangeImages,
  fileInputRef: externalFileInputRef,
  showPhotoButton = false,
  compact = false,
}) => {
  const internalFileInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = externalFileInputRef ?? internalFileInputRef;
  const blockRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const blocks = useMemo<NoteBlock[]>(() => {
    if (propBlocks && propBlocks.length > 0) return propBlocks;
    return parseContentToBlocks(fallbackContent);
  }, [propBlocks, fallbackContent]);

  const images = useMemo(() => propImages ?? [], [propImages]);

  const [focusBlockId, setFocusBlockId] = useState<string | null>(null);
  const [slashMenu, setSlashMenu] = useState<{
    blockId: string;
    query: string;
    activeIndex: number;
  } | null>(null);
  const [blockMenuId, setBlockMenuId] = useState<string | null>(null);
  const [dragBlockId, setDragBlockId] = useState<string | null>(null);
  const [dragOverBlockId, setDragOverBlockId] = useState<string | null>(null);
  const [confirmPhotoId, setConfirmPhotoId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const plainText = useMemo(() => blocksToPlainText(blocks), [blocks]);
  const charCount = plainText.length;
  const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;

  const numberedIndices = useMemo(() => {
    let counter = 0;
    return blocks.map((b) => {
      if (b.type === 'numbered') {
        counter += 1;
        return counter;
      }
      counter = 0;
      return 0;
    });
  }, [blocks]);

  useEffect(() => {
    if (focusBlockId && blockRefs.current[focusBlockId]) {
      const el = blockRefs.current[focusBlockId];
      if (el) {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
      setFocusBlockId(null);
    }
  }, [focusBlockId, blocks.length]);

  useEffect(() => {
    Object.values(blockRefs.current).forEach((el) => {
      if (el) {
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight}px`;
      }
    });
  }, [blocks.length, entityId]);

  const commitBlocks = (nextBlocks: NoteBlock[]) => {
    const safeBlocks =
      nextBlocks.length > 0
        ? nextBlocks
        : [{ id: createBlockId(), type: 'paragraph' as const, text: '' }];
    onChangeBlocks(safeBlocks, blocksToPlainText(safeBlocks));
  };

  const updateBlock = (blockId: string, patch: Partial<NoteBlock>) => {
    commitBlocks(
      blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b))
    );
  };

  const insertBlockAfter = (
    afterId: string,
    type: NoteBlockType = 'paragraph',
    text = ''
  ) => {
    const idx = blocks.findIndex((b) => b.id === afterId);
    const newBlock: NoteBlock = {
      id: createBlockId(),
      type,
      text,
      checked: type === 'todo' ? false : undefined,
      icon: type === 'callout' ? '💡' : undefined,
    };
    const next = [...blocks];
    next.splice(idx + 1, 0, newBlock);
    commitBlocks(next);
    if (type !== 'divider') {
      setFocusBlockId(newBlock.id);
    }
  };

  const appendBlockAtEnd = (type: NoteBlockType) => {
    const last = blocks[blocks.length - 1];
    if (last && last.type === 'paragraph' && last.text === '') {
      updateBlock(last.id, {
        type,
        checked: type === 'todo' ? false : undefined,
        icon: type === 'callout' ? '💡' : undefined,
      });
      if (type !== 'divider') setFocusBlockId(last.id);
    } else if (last) {
      insertBlockAfter(last.id, type);
    }
  };

  const deleteBlock = (blockId: string) => {
    const idx = blocks.findIndex((b) => b.id === blockId);
    const next = blocks.filter((b) => b.id !== blockId);
    commitBlocks(next);
    if (idx > 0 && next[idx - 1]) {
      setFocusBlockId(next[idx - 1].id);
    }
  };

  const duplicateBlock = (blockId: string) => {
    const idx = blocks.findIndex((b) => b.id === blockId);
    if (idx === -1) return;
    const copy: NoteBlock = { ...blocks[idx], id: createBlockId() };
    const next = [...blocks];
    next.splice(idx + 1, 0, copy);
    commitBlocks(next);
    setBlockMenuId(null);
  };

  const filteredCommands = useMemo(() => {
    if (!slashMenu) return [];
    const q = slashMenu.query.toLowerCase();
    return BLOCK_COMMANDS.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.hint.toLowerCase().includes(q) ||
        c.type.toLowerCase().includes(q)
    );
  }, [slashMenu]);

  const applySlashCommand = (blockId: string, cmdType: NoteBlockType) => {
    updateBlock(blockId, {
      type: cmdType,
      text: '',
      checked: cmdType === 'todo' ? false : undefined,
      icon: cmdType === 'callout' ? '💡' : undefined,
    });
    setSlashMenu(null);
    if (cmdType === 'divider') {
      insertBlockAfter(blockId, 'paragraph');
    } else {
      setFocusBlockId(blockId);
    }
  };

  const handleBlockTextChange = (block: NoteBlock, value: string) => {
    if (value.startsWith('/')) {
      setSlashMenu({
        blockId: block.id,
        query: value.slice(1),
        activeIndex: 0,
      });
    } else if (slashMenu?.blockId === block.id) {
      setSlashMenu(null);
    }

    if (block.type === 'paragraph') {
      if (value === '# ') {
        updateBlock(block.id, { type: 'h1', text: '' });
        return;
      }
      if (value === '## ') {
        updateBlock(block.id, { type: 'h2', text: '' });
        return;
      }
      if (value === '### ') {
        updateBlock(block.id, { type: 'h3', text: '' });
        return;
      }
      if (value === '- ' || value === '* ') {
        updateBlock(block.id, { type: 'bullet', text: '' });
        return;
      }
      if (value === '1. ') {
        updateBlock(block.id, { type: 'numbered', text: '' });
        return;
      }
      if (value === '[] ' || value === '[ ] ') {
        updateBlock(block.id, { type: 'todo', text: '', checked: false });
        return;
      }
      if (value === '> ') {
        updateBlock(block.id, { type: 'quote', text: '' });
        return;
      }
      if (value === '---') {
        updateBlock(block.id, { type: 'divider', text: '' });
        insertBlockAfter(block.id, 'paragraph');
        return;
      }
      if (value === '```') {
        updateBlock(block.id, { type: 'code', text: '' });
        return;
      }
    }

    updateBlock(block.id, { text: value });
  };

  const handleBlockKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    block: NoteBlock,
    index: number
  ) => {
    if (slashMenu && slashMenu.blockId === block.id) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashMenu((prev) =>
          prev
            ? {
                ...prev,
                activeIndex:
                  filteredCommands.length > 0
                    ? (prev.activeIndex + 1) % filteredCommands.length
                    : 0,
              }
            : null
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashMenu((prev) =>
          prev
            ? {
                ...prev,
                activeIndex:
                  filteredCommands.length > 0
                    ? (prev.activeIndex - 1 + filteredCommands.length) %
                      filteredCommands.length
                    : 0,
              }
            : null
        );
        return;
      }
      if (e.key === 'Enter' && filteredCommands.length > 0) {
        e.preventDefault();
        const cmd = filteredCommands[slashMenu.activeIndex] || filteredCommands[0];
        applySlashCommand(block.id, cmd.type);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashMenu(null);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey && block.type !== 'code') {
      e.preventDefault();
      if (
        (block.type === 'todo' ||
          block.type === 'bullet' ||
          block.type === 'numbered') &&
        block.text === ''
      ) {
        updateBlock(block.id, { type: 'paragraph', checked: undefined });
        return;
      }
      const nextType =
        block.type === 'todo' ||
        block.type === 'bullet' ||
        block.type === 'numbered'
          ? block.type
          : 'paragraph';
      insertBlockAfter(block.id, nextType);
      return;
    }

    if (e.key === 'Backspace' && block.text === '') {
      if (block.type !== 'paragraph') {
        e.preventDefault();
        updateBlock(block.id, { type: 'paragraph', checked: undefined });
        return;
      }
      if (blocks.length > 1) {
        e.preventDefault();
        deleteBlock(block.id);
      }
      return;
    }

    if (
      e.key === 'Backspace' &&
      index > 0 &&
      e.currentTarget.selectionStart === 0 &&
      e.currentTarget.selectionEnd === 0 &&
      blocks[index - 1]?.type === 'divider'
    ) {
      e.preventDefault();
      deleteBlock(blocks[index - 1].id);
      return;
    }

    if (e.key === 'ArrowUp' && index > 0) {
      const el = e.currentTarget;
      if (el.selectionStart === 0 && el.selectionEnd === 0) {
        e.preventDefault();
        const prevBlock = blocks[index - 1];
        if (prevBlock && prevBlock.type !== 'divider') {
          setFocusBlockId(prevBlock.id);
        }
      }
    }

    if (e.key === 'ArrowDown' && index < blocks.length - 1) {
      const el = e.currentTarget;
      if (el.selectionStart === el.value.length) {
        e.preventDefault();
        const nextBlock = blocks[index + 1];
        if (nextBlock && nextBlock.type !== 'divider') {
          setFocusBlockId(nextBlock.id);
        }
      }
    }
  };

  const appendImageFile = async (file: File) => {
    const ref = await storeEncryptedImage(file);
    const newImg: NoteImage = {
      id: `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      dataUrl: ref,
      createdAt: Date.now(),
    };
    onChangeImages([...images, newImg]);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          appendImageFile(file);
        }
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach(appendImageFile);
    e.target.value = '';
  };

  const handleConfirmDeletePhoto = () => {
    if (!confirmPhotoId) return;
    onChangeImages(images.filter((img) => img.id !== confirmPhotoId));
    setConfirmPhotoId(null);
  };

  const handleBlockDrop = (targetId: string) => {
    if (!dragBlockId || dragBlockId === targetId) {
      setDragBlockId(null);
      setDragOverBlockId(null);
      return;
    }
    const list = [...blocks];
    const fromIdx = list.findIndex((b) => b.id === dragBlockId);
    const toIdx = list.findIndex((b) => b.id === targetId);
    if (fromIdx !== -1 && toIdx !== -1) {
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      commitBlocks(list);
    }
    setDragBlockId(null);
    setDragOverBlockId(null);
  };

  return (
    <div
      className={compact ? 'notion-blocks-embedded' : undefined}
      onPaste={handlePaste}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={handleFileChange}
      />

      <div className="notion-quick-bar">
        {BLOCK_COMMANDS.filter((c) => c.type !== 'paragraph').map((cmd) => (
          <button
            key={cmd.type}
            type="button"
            className="notion-bar-btn"
            title={`${cmd.label} (${cmd.hint})`}
            onClick={() => appendBlockAtEnd(cmd.type)}
          >
            {cmd.icon}
          </button>
        ))}
        {showPhotoButton && (
          <button
            type="button"
            className="notion-bar-btn notion-bar-photo-btn"
            title="Добавить фото (или Ctrl+V)"
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus size={15} />
            <span>Фото</span>
          </button>
        )}
      </div>

      <div className="notion-blocks-list">
        {blocks.map((block, index) => {
          const currentNumber = numberedIndices[index];
          return (
            <div
              key={block.id}
              className={`notion-block-row ${
                dragBlockId === block.id ? 'is-dragging' : ''
              } ${dragOverBlockId === block.id ? 'is-drag-over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragBlockId && dragBlockId !== block.id) {
                  setDragOverBlockId(block.id);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleBlockDrop(block.id);
              }}
            >
              <div className="notion-gutter">
                <button
                  type="button"
                  className="gutter-btn"
                  title="Добавить блок ниже"
                  onClick={() => insertBlockAfter(block.id, 'paragraph')}
                >
                  <Plus size={14} />
                </button>
                <button
                  type="button"
                  className="gutter-btn"
                  title="Перетащить или открыть меню блока"
                  draggable
                  onDragStart={() => setDragBlockId(block.id)}
                  onDragEnd={() => {
                    setDragBlockId(null);
                    setDragOverBlockId(null);
                  }}
                  onClick={() =>
                    setBlockMenuId((prev) =>
                      prev === block.id ? null : block.id
                    )
                  }
                >
                  <GripVertical size={14} />
                </button>

                {blockMenuId === block.id && (
                  <div className="block-context-menu">
                    <button
                      type="button"
                      onClick={() => duplicateBlock(block.id)}
                    >
                      <Copy size={13} />
                      <span>Дублировать</span>
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => {
                        deleteBlock(block.id);
                        setBlockMenuId(null);
                      }}
                    >
                      <Trash2 size={13} />
                      <span>Удалить блок</span>
                    </button>
                  </div>
                )}
              </div>

              <div className={`notion-block-content type-${block.type}`}>
                {block.type === 'todo' && (
                  <input
                    type="checkbox"
                    className="notion-checkbox"
                    checked={Boolean(block.checked)}
                    onChange={(e) =>
                      updateBlock(block.id, { checked: e.target.checked })
                    }
                  />
                )}
                {block.type === 'bullet' && (
                  <span className="notion-bullet-dot">•</span>
                )}
                {block.type === 'numbered' && (
                  <span className="notion-number-idx">{currentNumber}.</span>
                )}
                {block.type === 'callout' && (
                  <span className="notion-callout-icon">
                    {block.icon || '💡'}
                  </span>
                )}

                {block.type === 'divider' ? (
                  <div
                    className="notion-divider-wrap"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' || e.key === 'Delete') {
                        e.preventDefault();
                        deleteBlock(block.id);
                      } else if (e.key === 'Enter') {
                        e.preventDefault();
                        insertBlockAfter(block.id, 'paragraph');
                      }
                    }}
                  >
                    <div className="notion-divider-line" />
                    <button
                      type="button"
                      className="divider-delete-btn"
                      title="Удалить разделитель"
                      onClick={() => deleteBlock(block.id)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <textarea
                    ref={(el) => {
                      blockRefs.current[block.id] = el;
                    }}
                    rows={1}
                    className={`notion-block-input ${
                      block.type === 'todo' && block.checked ? 'is-checked' : ''
                    }`}
                    value={block.text}
                    placeholder={
                      block.type === 'paragraph'
                        ? index === 0
                          ? 'Начните писать или введите / для команд...'
                          : "Введите '/' для команд"
                        : block.type === 'h1'
                        ? 'Заголовок 1'
                        : block.type === 'h2'
                        ? 'Заголовок 2'
                        : block.type === 'h3'
                        ? 'Заголовок 3'
                        : block.type === 'todo'
                        ? 'Задача...'
                        : block.type === 'code'
                        ? 'Код...'
                        : 'Текст...'
                    }
                    onChange={(e) => {
                      e.currentTarget.style.height = 'auto';
                      e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                      handleBlockTextChange(block, e.target.value);
                    }}
                    onKeyDown={(e) => handleBlockKeyDown(e, block, index)}
                  />
                )}

                {slashMenu && slashMenu.blockId === block.id && (
                  <div className="slash-menu">
                    <div className="slash-menu-title">Блоки</div>
                    {filteredCommands.length === 0 ? (
                      <div className="slash-empty">Ничего не найдено</div>
                    ) : (
                      filteredCommands.map((cmd, idx) => (
                        <button
                          key={cmd.type}
                          type="button"
                          className={`slash-item ${
                            idx === slashMenu.activeIndex ? 'active' : ''
                          }`}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            applySlashCommand(block.id, cmd.type);
                          }}
                        >
                          <span className="slash-item-icon">{cmd.icon}</span>
                          <span className="slash-item-label">{cmd.label}</span>
                          <span className="slash-item-hint">{cmd.hint}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {images.length > 0 && (
        <div className="note-images-grid">
          {images.map((img) => (
            <div key={img.id} className="note-image-item">
              <ResolvedNoteImg
                src={img.dataUrl}
                alt="Вложение"
                onClick={() => setLightboxUrl(img.dataUrl)}
              />
              <button
                type="button"
                className="note-image-delete"
                title="Удалить фото"
                onClick={() => setConfirmPhotoId(img.id)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="editor-footer">
        <span>
          {wordCount} слов · {charCount} символов
          {images.length > 0 ? ` · ${images.length} фото` : ''}
        </span>
        <span>Введите «/» для блоков · Ctrl + V для фото</span>
      </div>

      {confirmPhotoId && (
        <ConfirmModal
          title="Удалить фото?"
          message="Фотография будет удалена."
          onConfirm={handleConfirmDeletePhoto}
          onCancel={() => setConfirmPhotoId(null)}
        />
      )}

      {lightboxUrl && (
        <div className="modal-backdrop" onClick={() => setLightboxUrl(null)}>
          <div className="lightbox-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="lightbox-close"
              onClick={() => setLightboxUrl(null)}
            >
              <X size={18} />
            </button>
            <ResolvedNoteImg
              src={lightboxUrl}
              alt="Просмотр"
              className="lightbox-img"
            />
          </div>
        </div>
      )}
    </div>
  );
};
