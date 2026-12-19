import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Home,
  Image as ImageIcon,
  Pin,
  Repeat,
  Trash2,
} from 'lucide-react';
import type { DeadlineCompletionEntry, DeadlineNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import { advanceDueDate, formatRepeatLabel } from '../utils/deadlineUtils';
import {
  formatElapsedCompound,
  formatRelativeTime,
  formatTrackerDateTime,
} from '../utils/relativeTime';

interface DeadlineCardProps {
  deadline: DeadlineNode;
  pathLabel?: string;
  onOpen: (id: string) => void;
  onUpdate: (
    id: string,
    patch: Partial<Pick<DeadlineNode, 'dueAt' | 'completedAt' | 'history'>>
  ) => void;
  onEditCover: (deadline: DeadlineNode) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onDelete: (id: string) => void;
}

const DANGER_RED = '#f87171';
const WARN_AMBER = '#fbbf24';
const DONE_GREEN = '#34d399';

export const DeadlineCard: React.FC<DeadlineCardProps> = ({
  deadline,
  pathLabel,
  onOpen,
  onUpdate,
  onEditCover,
  onTogglePin,
  onTogglePinToHome,
  onDelete,
}) => {
  const [now, setNow] = useState(() => Date.now());
  const resolvedCover = useResolvedImage(deadline.coverImage);
  const hasBg = Boolean(resolvedCover);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const isOneOffDone =
    deadline.repeat === 'none' && Boolean(deadline.completedAt);
  const diffMs = deadline.dueAt - now;
  const isOverdue = !isOneOffDone && diffMs <= 0;
  const isSoon = !isOneOffDone && !isOverdue && diffMs <= 24 * 60 * 60 * 1000;

  const baseColor = deadline.accentColor || '#60a5fa';
  const activeColor = isOneOffDone
    ? DONE_GREEN
    : isOverdue
      ? DANGER_RED
      : isSoon
        ? WARN_AMBER
        : baseColor;

  const handleComplete = () => {
    const ts = Date.now();
    setNow(ts);
    const entry: DeadlineCompletionEntry = {
      id: `dl-${ts.toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      dueAt: deadline.dueAt,
      completedAt: ts,
      wasOverdue: ts > deadline.dueAt,
    };

    if (deadline.repeat === 'none') {
      onUpdate(deadline.id, {
        completedAt: ts,
        history: [entry, ...deadline.history],
      });
    } else {
      const nextDue = advanceDueDate(
        deadline.dueAt,
        deadline.repeat,
        deadline.customDays,
        ts
      );
      onUpdate(deadline.id, {
        dueAt: nextDue,
        completedAt: undefined,
        history: [entry, ...deadline.history],
      });
    }
  };

  return (
    <div
      className={`tracker-card deadline-card ${hasBg ? 'has-bg' : ''} ${
        isOverdue ? 'is-overdue' : ''
      }`}
      onClick={() => onOpen(deadline.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(deadline.id);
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
          <div className="note-card-icon" style={{ color: activeColor }}>
            {deadline.icon ? (
              <span className="note-card-emoji">{deadline.icon}</span>
            ) : (
              <CalendarClock size={16} strokeWidth={1.9} />
            )}
          </div>
          <h3 className="note-card-title">{deadline.title}</h3>

          <div
            className="note-card-actions"
            onClick={(e) => e.stopPropagation()}
          >
            {deadline.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`note-action-btn ${
                  deadline.pinnedToHome ? 'pinned' : ''
                }`}
                title={
                  deadline.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(deadline.id)}
              >
                <Home size={13} />
              </button>
            )}
            <button
              type="button"
              className={`note-action-btn ${deadline.pinned ? 'pinned' : ''}`}
              title={deadline.pinned ? 'Открепить' : 'Закрепить'}
              onClick={() => onTogglePin(deadline.id)}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn"
              title="Фон виджета"
              onClick={() => onEditCover(deadline)}
            >
              <ImageIcon size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn danger"
              title="Удалить дедлайн"
              onClick={() => onDelete(deadline.id)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="deadline-meta-row">
          <span className="deadline-repeat-pill">
            <Repeat size={10} />
            <span>{formatRepeatLabel(deadline.repeat, deadline.customDays)}</span>
          </span>
          <span className="tracker-date-pill">
            <Clock size={11} />
            <span>{formatTrackerDateTime(deadline.dueAt, now)}</span>
          </span>
        </div>

        <div className="streak-body">
          {isOneOffDone ? (
            <>
              <div className="streak-caption" style={{ color: DONE_GREEN }}>
                Выполнено
              </div>
              <div className="streak-elapsed" style={{ color: DONE_GREEN }}>
                <CheckCircle2
                  size={18}
                  style={{ display: 'inline', marginRight: 6, verticalAlign: '-3px' }}
                />
                {formatTrackerDateTime(deadline.completedAt!, now)}
              </div>
            </>
          ) : isOverdue ? (
            <>
              <div className="streak-caption" style={{ color: DANGER_RED }}>
                <AlertCircle
                  size={11}
                  style={{ display: 'inline', marginRight: 4, verticalAlign: '-1px' }}
                />
                Просрочено · до события
              </div>
              <div className="streak-elapsed" style={{ color: DANGER_RED }}>
                {formatRelativeTime(deadline.dueAt, now)}
              </div>
            </>
          ) : (
            <>
              <div className="streak-caption">До события</div>
              <div className="streak-elapsed" style={{ color: activeColor }}>
                {formatElapsedCompound(now, deadline.dueAt)}
              </div>
            </>
          )}
        </div>

        <div
          className="tracker-card-footer"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="tracker-footer-stat">
            {deadline.history.length > 0
              ? `Выполнено: ${deadline.history.length}`
              : 'Ещё не отмечалось'}
          </span>

          {!isOneOffDone && (
            <button
              type="button"
              className={`deadline-done-btn ${isOverdue ? 'is-overdue' : ''}`}
              style={
                !isOverdue
                  ? { color: activeColor, borderColor: `${activeColor}55` }
                  : undefined
              }
              onClick={handleComplete}
              title={
                deadline.repeat === 'none'
                  ? 'Отметить выполненным'
                  : 'Отметить выполненным и начать новый отсчёт'
              }
            >
              <Check size={13} />
              <span>Выполнено</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
