import React, { useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  closestCorners,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type {
  CollisionDetection,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlignLeft,
  Calendar,
  CheckSquare,
  Columns3,
  GripVertical,
  Home,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BoardNode,
  KanbanCardItem,
  KanbanColumn,
  KanbanPriority,
} from '../types';
import { useResolvedImage } from '../utils/blobStore';
import { ConfirmModal } from './ConfirmModal';
import { KanbanCardModal } from './KanbanCardModal';
import { ResolvedNoteImg } from './NotionBlocksEditor';

interface BoardEditorProps {
  board: BoardNode;
  onUpdate: (
    id: string,
    patch: Partial<
      Pick<BoardNode, 'title' | 'icon' | 'coverImage' | 'columns' | 'cards'>
    >
  ) => void;
  onEditCover: (board: BoardNode) => void;
  onTogglePinToHome?: (id: string) => void;
  onDelete: (id: string) => void;
}

const BOARD_ICONS = ['📋', '🚀', '🎯', '⚡', '💡', '🛠️', '📌', '✨'];
const COLUMN_COLORS = [
  '#94a3b8',
  '#60a5fa',
  '#34d399',
  '#fbbf24',
  '#a78bfa',
  '#f472b6',
  '#f87171',
  '#2dd4bf',
];

const PRIORITY_META: Record<
  KanbanPriority,
  { label: string; className: string }
> = {
  high: { label: 'Высокий', className: 'high' },
  medium: { label: 'Средний', className: 'medium' },
  low: { label: 'Низкий', className: 'low' },
};

const formatShortDue = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
  });
};

const isOverdue = (iso: string) => {
  const today = new Date().toISOString().slice(0, 10);
  return iso < today;
};

const normalizeCardsOrder = (cards: KanbanCardItem[]): KanbanCardItem[] => {
  const counters: Record<string, number> = {};
  return cards.map((card) => {
    const idx = counters[card.columnId] ?? 0;
    counters[card.columnId] = idx + 1;
    return { ...card, order: idx };
  });
};

interface CardFaceProps {
  card: KanbanCardItem;
  isOverlay?: boolean;
  onOpen?: (card: KanbanCardItem) => void;
}

const KanbanCardFace: React.FC<CardFaceProps> = ({
  card,
  isOverlay,
  onOpen,
}) => {
  const blockTodos = (card.blocks || []).filter((b) => b.type === 'todo');
  const legacyChecklist = card.checklist || [];
  const totalTodos = blockTodos.length + legacyChecklist.length;
  const doneTodos =
    blockTodos.filter((b) => b.checked).length +
    legacyChecklist.filter((i) => i.done).length;
  const images = card.images || [];
  const tags = card.tags || [];
  const hasMeta =
    Boolean(card.description) ||
    totalTodos > 0 ||
    Boolean(card.dueDate) ||
    images.length > 0;

  return (
    <div
      className={`kanban-card ${isOverlay ? 'is-overlay' : ''}`}
      style={
        card.coverColor
          ? {
              borderTop: `3px solid ${card.coverColor}`,
              backgroundImage: `linear-gradient(180deg, ${card.coverColor}14 0%, transparent 48%)`,
            }
          : undefined
      }
      onClick={() => onOpen?.(card)}
    >
      {images.length > 0 && (
        <div className="kanban-card-thumb">
          <ResolvedNoteImg src={images[0].dataUrl} alt="" />
        </div>
      )}

      {(card.priority || tags.length > 0) && (
        <div className="kanban-card-badges">
          {card.priority && (
            <span
              className={`kanban-priority-badge ${
                PRIORITY_META[card.priority].className
              }`}
            >
              {PRIORITY_META[card.priority].label}
            </span>
          )}
          {tags.map((tag) => (
            <span key={tag} className="kanban-tag-pill">
              {tag}
            </span>
          ))}
        </div>
      )}

      <div className="kanban-card-title-row">
        {card.icon && <span className="kanban-card-emoji">{card.icon}</span>}
        <div className="kanban-card-title">{card.title}</div>
      </div>

      {card.description && (
        <div className="kanban-card-desc">{card.description}</div>
      )}

      {hasMeta && (
        <div className="kanban-card-meta">
          {card.dueDate && (
            <span
              className={`kanban-meta-chip ${
                isOverdue(card.dueDate) ? 'overdue' : ''
              }`}
            >
              <Calendar size={11} />
              <span>{formatShortDue(card.dueDate)}</span>
            </span>
          )}
          {totalTodos > 0 && (
            <span
              className={`kanban-meta-chip ${
                doneTodos === totalTodos ? 'complete' : ''
              }`}
            >
              <CheckSquare size={11} />
              <span>
                {doneTodos}/{totalTodos}
              </span>
            </span>
          )}
          {images.length > 0 && (
            <span className="kanban-meta-chip" title="Прикреплённые фото">
              <ImageIcon size={11} />
              <span>{images.length}</span>
            </span>
          )}
          {card.description && (
            <span className="kanban-meta-icon" title="Есть описание">
              <AlignLeft size={12} />
            </span>
          )}
        </div>
      )}
    </div>
  );
};

interface SortableCardProps {
  card: KanbanCardItem;
  onOpen: (card: KanbanCardItem) => void;
}

const SortableKanbanCard: React.FC<SortableCardProps> = ({ card, onOpen }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `card-${card.id}`,
    data: { type: 'card', card, columnId: card.columnId },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.28 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <KanbanCardFace card={card} onOpen={onOpen} />
    </div>
  );
};

interface ColumnViewProps {
  column: KanbanColumn;
  cards: KanbanCardItem[];
  totalInColumn: number;
  canDeleteColumn: boolean;
  onRenameColumn: (colId: string, title: string) => void;
  onChangeColor: (colId: string, color: string) => void;
  onDeleteColumn: (colId: string) => void;
  onAddCard: (colId: string, title: string) => void;
  onOpenCard: (card: KanbanCardItem) => void;
}

const KanbanColumnView: React.FC<ColumnViewProps> = ({
  column,
  cards,
  totalInColumn,
  canDeleteColumn,
  onRenameColumn,
  onChangeColor,
  onDeleteColumn,
  onAddCard,
  onOpenCard,
}) => {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(column.title);
  const [colorOpen, setColorOpen] = useState(false);
  const [addingCard, setAddingCard] = useState(false);
  const [newCardTitle, setNewCardTitle] = useState('');

  const {
    attributes,
    listeners,
    setNodeRef: setColNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `col-${column.id}`,
    data: { type: 'column', columnId: column.id },
  });

  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `drop-${column.id}`,
    data: { type: 'column', columnId: column.id },
  });

  const colStyle: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
  };

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== column.title) {
      onRenameColumn(column.id, trimmed);
    } else {
      setTitleDraft(column.title);
    }
    setEditingTitle(false);
  };

  const handleCreateCard = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCardTitle.trim();
    if (!trimmed) return;
    onAddCard(column.id, trimmed);
    setNewCardTitle('');
  };

  const wipExceeded =
    column.wipLimit !== undefined && totalInColumn > column.wipLimit;

  return (
    <div
      ref={setColNodeRef}
      style={colStyle}
      className={`kanban-column ${isOver ? 'is-drop-over' : ''}`}
    >
      <div className="kanban-col-header">
        <button
          type="button"
          className="kanban-col-drag"
          title="Переместить колонку"
          {...attributes}
          {...listeners}
        >
          <GripVertical size={14} />
        </button>

        <div className="kanban-col-color-wrap">
          <button
            type="button"
            className="kanban-col-dot-btn"
            style={{ backgroundColor: column.color }}
            title="Цвет колонки"
            onClick={() => setColorOpen((o) => !o)}
          />
          {colorOpen && (
            <div
              className="kanban-color-popover"
              onMouseLeave={() => setColorOpen(false)}
            >
              {COLUMN_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`accent-dot-btn ${
                    column.color === c ? 'selected' : ''
                  }`}
                  style={{ backgroundColor: c }}
                  onClick={() => {
                    onChangeColor(column.id, c);
                    setColorOpen(false);
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {editingTitle ? (
          <input
            type="text"
            className="kanban-col-title-input"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle();
              if (e.key === 'Escape') {
                setTitleDraft(column.title);
                setEditingTitle(false);
              }
            }}
            autoFocus
          />
        ) : (
          <h3
            className="kanban-col-title"
            onClick={() => {
              setTitleDraft(column.title);
              setEditingTitle(true);
            }}
            title="Нажмите, чтобы переименовать"
          >
            {column.title}
          </h3>
        )}

        <span
          className={`kanban-col-count ${wipExceeded ? 'wip-exceeded' : ''}`}
          title="Количество задач"
        >
          {totalInColumn}
          {column.wipLimit ? ` / ${column.wipLimit}` : ''}
        </span>

        <div className="kanban-col-actions">
          <button
            type="button"
            className="note-action-btn"
            title="Добавить задачу"
            onClick={() => setAddingCard(true)}
          >
            <Plus size={14} />
          </button>
          {canDeleteColumn && (
            <button
              type="button"
              className="note-action-btn danger"
              title="Удалить колонку"
              onClick={() => onDeleteColumn(column.id)}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      <div ref={setDropRef} className="kanban-col-cards">
        <SortableContext
          items={cards.map((c) => `card-${c.id}`)}
          strategy={verticalListSortingStrategy}
        >
          {cards.map((card) => (
            <SortableKanbanCard
              key={card.id}
              card={card}
              onOpen={onOpenCard}
            />
          ))}
        </SortableContext>

        {cards.length === 0 && !addingCard && (
          <div className="kanban-col-empty">Перетащите задачу сюда</div>
        )}
      </div>

      {addingCard ? (
        <form onSubmit={handleCreateCard} className="kanban-add-card-form">
          <input
            type="text"
            className="text-input kanban-add-card-input"
            value={newCardTitle}
            onChange={(e) => setNewCardTitle(e.target.value)}
            placeholder="Название задачи..."
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setAddingCard(false);
                setNewCardTitle('');
              }
            }}
          />
          <div className="kanban-add-card-actions">
            <button
              type="submit"
              className="primary-btn kanban-mini-btn"
              disabled={!newCardTitle.trim()}
            >
              Добавить
            </button>
            <button
              type="button"
              className="icon-ghost-btn"
              onClick={() => {
                setAddingCard(false);
                setNewCardTitle('');
              }}
            >
              <X size={15} />
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className="kanban-add-card-btn"
          onClick={() => setAddingCard(true)}
        >
          <Plus size={14} />
          <span>Добавить задачу</span>
        </button>
      )}
    </div>
  );
};

export const BoardEditor: React.FC<BoardEditorProps> = ({
  board,
  onUpdate,
  onEditCover,
  onTogglePinToHome,
  onDelete,
}) => {
  const [title, setTitle] = useState(board.title);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<KanbanPriority | 'all'>(
    'all'
  );
  const [compact, setCompact] = useState(false);
  const [addingColumn, setAddingColumn] = useState(false);
  const [newColTitle, setNewColTitle] = useState('');
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [confirmDeleteColId, setConfirmDeleteColId] = useState<string | null>(
    null
  );

  // Drag state
  const [draftCards, setDraftCards] = useState<KanbanCardItem[] | null>(null);
  const [activeDrag, setActiveDrag] = useState<
    | { type: 'card'; card: KanbanCardItem }
    | { type: 'column'; column: KanbanColumn }
    | null
  >(null);

  // Canvas drag-to-pan
  const viewportRef = useRef<HTMLDivElement>(null);
  const panStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });
  const [isPanning, setIsPanning] = useState(false);

  const resolvedCover = useResolvedImage(board.coverImage);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    })
  );

  const currentCards = draftCards ?? board.cards;

  const filteredCardsByColumn = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const map: Record<string, KanbanCardItem[]> = {};
    for (const col of board.columns) map[col.id] = [];

    const sorted = [...currentCards].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0)
    );
    for (const card of sorted) {
      if (priorityFilter !== 'all' && card.priority !== priorityFilter) {
        continue;
      }
      if (q) {
        const matchTitle = card.title.toLowerCase().includes(q);
        const matchDesc = card.description?.toLowerCase().includes(q);
        const matchTag = card.tags?.some((t) => t.toLowerCase().includes(q));
        if (!matchTitle && !matchDesc && !matchTag) continue;
      }
      if (!map[card.columnId]) map[card.columnId] = [];
      map[card.columnId].push(card);
    }
    return map;
  }, [board.columns, currentCards, priorityFilter, searchQuery]);

  const totalByColumn = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const card of currentCards) {
      counts[card.columnId] = (counts[card.columnId] ?? 0) + 1;
    }
    return counts;
  }, [currentCards]);

  const selectedCard = selectedCardId
    ? board.cards.find((c) => c.id === selectedCardId) ?? null
    : null;

  const collisionDetection: CollisionDetection = (args) => {
    const activeType = args.active.data.current?.type;
    if (activeType === 'column') {
      const colContainers = args.droppableContainers.filter(
        (c) => String(c.id).startsWith('col-')
      );
      return closestCenter({ ...args, droppableContainers: colContainers });
    }
    const cardAndDropContainers = args.droppableContainers.filter(
      (c) => !String(c.id).startsWith('col-')
    );
    const pointerHits = pointerWithin({
      ...args,
      droppableContainers: cardAndDropContainers,
    });
    if (pointerHits.length > 0) return pointerHits;
    return closestCorners({
      ...args,
      droppableContainers: cardAndDropContainers,
    });
  };

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current;
    if (data?.type === 'column') {
      const col = board.columns.find((c) => c.id === data.columnId);
      if (col) setActiveDrag({ type: 'column', column: col });
      return;
    }
    if (data?.type === 'card') {
      const card = board.cards.find((c) => c.id === data.card.id);
      if (card) {
        setDraftCards([...board.cards].sort((a, b) => a.order - b.order));
        setActiveDrag({ type: 'card', card });
      }
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over || active.data.current?.type !== 'card') return;

    const activeCardId = String(active.id).replace(/^card-/, '');
    const overId = String(over.id);

    setDraftCards((prev) => {
      const list = prev ?? board.cards;
      const activeIdx = list.findIndex((c) => c.id === activeCardId);
      if (activeIdx === -1) return prev;
      const activeCard = list[activeIdx];

      let targetColumnId = activeCard.columnId;
      let overCardIdx = -1;

      if (overId.startsWith('drop-')) {
        targetColumnId = overId.replace(/^drop-/, '');
      } else if (overId.startsWith('card-')) {
        const overCardId = overId.replace(/^card-/, '');
        overCardIdx = list.findIndex((c) => c.id === overCardId);
        if (overCardIdx !== -1) {
          targetColumnId = list[overCardIdx].columnId;
        }
      }

      if (activeCard.columnId === targetColumnId) {
        if (overCardIdx !== -1 && activeIdx !== overCardIdx) {
          return normalizeCardsOrder(arrayMove(list, activeIdx, overCardIdx));
        }
        return prev;
      }

      // Moving across columns
      const updated = list.map((c) =>
        c.id === activeCardId ? { ...c, columnId: targetColumnId } : c
      );
      const movedIdx = updated.findIndex((c) => c.id === activeCardId);

      if (overCardIdx !== -1) {
        return normalizeCardsOrder(arrayMove(updated, movedIdx, overCardIdx));
      }

      // Dropped onto empty column or bottom of column -> place at end
      const [moved] = updated.splice(movedIdx, 1);
      updated.push(moved);
      return normalizeCardsOrder(updated);
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const dragType = active.data.current?.type;

    if (dragType === 'column') {
      if (over && active.id !== over.id) {
        const activeColId = String(active.id).replace(/^col-/, '');
        const overColId = String(over.id).replace(/^col-/, '');
        const oldIdx = board.columns.findIndex((c) => c.id === activeColId);
        const newIdx = board.columns.findIndex((c) => c.id === overColId);
        if (oldIdx !== -1 && newIdx !== -1) {
          onUpdate(board.id, {
            columns: arrayMove(board.columns, oldIdx, newIdx),
          });
        }
      }
      setActiveDrag(null);
      return;
    }

    if (dragType === 'card') {
      if (draftCards) {
        onUpdate(board.id, { cards: normalizeCardsOrder(draftCards) });
      }
      setDraftCards(null);
      setActiveDrag(null);
    }
  };

  const handleDragCancel = () => {
    setDraftCards(null);
    setActiveDrag(null);
  };

  const handleTitleBlur = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== board.title) {
      onUpdate(board.id, { title: trimmed });
    } else if (!trimmed) {
      setTitle(board.title);
    }
  };

  const handleAddColumn = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newColTitle.trim();
    if (!trimmed) return;
    const nextCol: KanbanColumn = {
      id: `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      title: trimmed,
      color: COLUMN_COLORS[board.columns.length % COLUMN_COLORS.length],
    };
    onUpdate(board.id, { columns: [...board.columns, nextCol] });
    setNewColTitle('');
    setAddingColumn(false);
  };

  const handleRenameColumn = (colId: string, nextTitle: string) => {
    onUpdate(board.id, {
      columns: board.columns.map((c) =>
        c.id === colId ? { ...c, title: nextTitle } : c
      ),
    });
  };

  const handleChangeColColor = (colId: string, color: string) => {
    onUpdate(board.id, {
      columns: board.columns.map((c) => (c.id === colId ? { ...c, color } : c)),
    });
  };

  const handleConfirmDeleteColumn = () => {
    if (!confirmDeleteColId) return;
    onUpdate(board.id, {
      columns: board.columns.filter((c) => c.id !== confirmDeleteColId),
      cards: board.cards.filter((c) => c.columnId !== confirmDeleteColId),
    });
    setConfirmDeleteColId(null);
  };

  const handleAddCard = (columnId: string, cardTitle: string) => {
    const colCards = board.cards.filter((c) => c.columnId === columnId);
    const maxOrder = colCards.reduce((m, c) => Math.max(m, c.order ?? 0), -1);
    const newCard: KanbanCardItem = {
      id: `card-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      columnId,
      order: maxOrder + 1,
      title: cardTitle,
      createdAt: Date.now(),
    };
    onUpdate(board.id, { cards: [...board.cards, newCard] });
  };

  const handleUpdateCard = (
    cardId: string,
    patch: Partial<KanbanCardItem>
  ) => {
    onUpdate(board.id, {
      cards: board.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
    });
  };

  const handleMoveCardColumn = (cardId: string, targetColumnId: string) => {
    const targetCards = board.cards.filter((c) => c.columnId === targetColumnId);
    const maxOrder = targetCards.reduce(
      (m, c) => Math.max(m, c.order ?? 0),
      -1
    );
    onUpdate(board.id, {
      cards: normalizeCardsOrder(
        board.cards.map((c) =>
          c.id === cardId
            ? { ...c, columnId: targetColumnId, order: maxOrder + 1 }
            : c
        )
      ),
    });
  };

  const handleDeleteCard = (cardId: string) => {
    onUpdate(board.id, {
      cards: board.cards.filter((c) => c.id !== cardId),
    });
    if (selectedCardId === cardId) setSelectedCardId(null);
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    // Pan only when grabbing empty canvas background (not cards, inputs, buttons, or columns)
    const isCanvasBg =
      target === viewportRef.current ||
      target.classList.contains('kanban-columns-row') ||
      target.classList.contains('kanban-canvas-inner');
    if (!isCanvasBg || !viewportRef.current) return;

    panStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: viewportRef.current.scrollLeft,
      scrollTop: viewportRef.current.scrollTop,
    };
    setIsPanning(true);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!panStateRef.current.active || !viewportRef.current) return;
    const dx = e.clientX - panStateRef.current.startX;
    const dy = e.clientY - panStateRef.current.startY;
    viewportRef.current.scrollLeft = panStateRef.current.scrollLeft - dx;
    viewportRef.current.scrollTop = panStateRef.current.scrollTop - dy;
  };

  const stopPanning = () => {
    if (panStateRef.current.active) {
      panStateRef.current.active = false;
      setIsPanning(false);
    }
  };

  return (
    <div className="board-editor-shell">
      {resolvedCover && (
        <div className="kanban-cover-banner">
          <img src={resolvedCover} alt="" />
        </div>
      )}

      <div className="kanban-toolbar">
        <div className="kanban-toolbar-left">
          <div className="kanban-icon-wrap">
            <button
              type="button"
              className="kanban-icon-btn"
              onClick={() => setIconPickerOpen((o) => !o)}
              title="Иконка доски"
            >
              {board.icon ? (
                <span>{board.icon}</span>
              ) : (
                <Columns3 size={18} />
              )}
            </button>
            {iconPickerOpen && (
              <div
                className="kanban-icon-popover"
                onMouseLeave={() => setIconPickerOpen(false)}
              >
                {BOARD_ICONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className={`tracker-icon-btn ${
                      board.icon === emoji ? 'selected' : ''
                    }`}
                    onClick={() => {
                      onUpdate(board.id, { icon: emoji });
                      setIconPickerOpen(false);
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

          <input
            type="text"
            className="kanban-title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={handleTitleBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            placeholder="Название доски..."
          />
        </div>

        <div className="kanban-toolbar-right">
          <div className="search-box kanban-search">
            <Search size={14} className="search-icon" />
            <input
              type="text"
              className="search-input"
              placeholder="Фильтр задач..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setSearchQuery('')}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="kanban-filter-pills">
            {(['all', 'high', 'medium', 'low'] as const).map((p) => (
              <button
                key={p}
                type="button"
                className={`kanban-filter-pill ${
                  priorityFilter === p ? 'active' : ''
                }`}
                onClick={() => setPriorityFilter(p)}
              >
                {p === 'all' ? 'Все' : PRIORITY_META[p].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="ghost-btn"
            onClick={() => setCompact((c) => !c)}
            title={compact ? 'Обычный вид колонок' : 'Компактный вид'}
          >
            {compact ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
          </button>

          <button
            type="button"
            className="ghost-btn"
            onClick={() => onEditCover(board)}
            title="Фон / баннер доски"
          >
            <ImageIcon size={15} />
            <span>Фон</span>
          </button>

          {board.parentId !== null && onTogglePinToHome && (
            <button
              type="button"
              className={`ghost-btn ${board.pinnedToHome ? 'is-pinned' : ''}`}
              onClick={() => onTogglePinToHome(board.id)}
              title={
                board.pinnedToHome
                  ? 'Убрать с главного экрана'
                  : 'Закрепить на главном экране'
              }
            >
              <Home size={15} />
            </button>
          )}

          <button
            type="button"
            className="icon-btn danger"
            onClick={() => onDelete(board.id)}
            title="Удалить доску"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      <div
        ref={viewportRef}
        className={`kanban-canvas-viewport ${isPanning ? 'is-panning' : ''} ${
          compact ? 'is-compact' : ''
        }`}
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={stopPanning}
        onMouseLeave={stopPanning}
      >
        <div className="kanban-canvas-inner">
          <DndContext
            sensors={sensors}
            collisionDetection={collisionDetection}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            <SortableContext
              items={board.columns.map((c) => `col-${c.id}`)}
              strategy={horizontalListSortingStrategy}
            >
              <div className="kanban-columns-row">
                {board.columns.map((col) => (
                  <KanbanColumnView
                    key={col.id}
                    column={col}
                    cards={filteredCardsByColumn[col.id] || []}
                    totalInColumn={totalByColumn[col.id] ?? 0}
                    canDeleteColumn={board.columns.length > 1}
                    onRenameColumn={handleRenameColumn}
                    onChangeColor={handleChangeColColor}
                    onDeleteColumn={(id) => setConfirmDeleteColId(id)}
                    onAddCard={handleAddCard}
                    onOpenCard={(card) => setSelectedCardId(card.id)}
                  />
                ))}

                {addingColumn ? (
                  <form
                    onSubmit={handleAddColumn}
                    className="kanban-add-col-card"
                  >
                    <input
                      type="text"
                      className="text-input"
                      value={newColTitle}
                      onChange={(e) => setNewColTitle(e.target.value)}
                      placeholder="Название колонки..."
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setAddingColumn(false);
                          setNewColTitle('');
                        }
                      }}
                    />
                    <div className="kanban-add-card-actions">
                      <button
                        type="submit"
                        className="primary-btn kanban-mini-btn"
                        disabled={!newColTitle.trim()}
                      >
                        Создать
                      </button>
                      <button
                        type="button"
                        className="icon-ghost-btn"
                        onClick={() => {
                          setAddingColumn(false);
                          setNewColTitle('');
                        }}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="kanban-add-col-btn"
                    onClick={() => setAddingColumn(true)}
                  >
                    <Plus size={16} />
                    <span>Добавить колонку</span>
                  </button>
                )}
              </div>
            </SortableContext>

            <DragOverlay adjustScale={false}>
              {activeDrag?.type === 'card' ? (
                <KanbanCardFace card={activeDrag.card} isOverlay />
              ) : activeDrag?.type === 'column' ? (
                <div className="kanban-column is-overlay">
                  <div className="kanban-col-header">
                    <span
                      className="kanban-col-dot-btn"
                      style={{ backgroundColor: activeDrag.column.color }}
                    />
                    <h3 className="kanban-col-title">
                      {activeDrag.column.title}
                    </h3>
                    <span className="kanban-col-count">
                      {totalByColumn[activeDrag.column.id] ?? 0}
                    </span>
                  </div>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>
      </div>

      {selectedCard && (
        <KanbanCardModal
          card={selectedCard}
          columns={board.columns}
          onClose={() => setSelectedCardId(null)}
          onSave={handleUpdateCard}
          onMoveColumn={handleMoveCardColumn}
          onDelete={handleDeleteCard}
        />
      )}

      {confirmDeleteColId && (
        <ConfirmModal
          title="Удалить колонку?"
          message="Колонка и все задачи внутри неё будут удалены."
          onConfirm={handleConfirmDeleteColumn}
          onCancel={() => setConfirmDeleteColId(null)}
        />
      )}
    </div>
  );
};
