import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Home,
  Image as ImageIcon,
  Pin,
  ShieldCheck,
  Trash2,
  Trophy,
} from 'lucide-react';
import type { StreakNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import {
  formatElapsedCompound,
  formatTrackerDateTime,
} from '../utils/relativeTime';

interface StreakCardProps {
  streak: StreakNode;
  pathLabel?: string;
  onOpen: (id: string) => void;
  onEditCover: (streak: StreakNode) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onDelete: (id: string) => void;
}

const DANGER_RED = '#f87171';

export const StreakCard: React.FC<StreakCardProps> = ({
  streak,
  pathLabel,
  onOpen,
  onEditCover,
  onTogglePin,
  onTogglePinToHome,
  onDelete,
}) => {
  const [now, setNow] = useState(() => Date.now());
  const resolvedCover = useResolvedImage(streak.coverImage);
  const hasBg = Boolean(resolvedCover);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const color = streak.accentColor || 'var(--accent)';
  const elapsedMs = Math.max(0, now - streak.startedAt);
  const elapsedDays = elapsedMs / (24 * 60 * 60 * 1000);
  const isLimitMode = streak.thresholdMode === 'limit';
  const isLimitExceeded =
    isLimitMode && Boolean(streak.goalDays) && elapsedDays >= streak.goalDays!;
  const activeColor = isLimitExceeded ? DANGER_RED : color;
  const goalPct = streak.goalDays
    ? Math.min(100, Math.round((elapsedDays / streak.goalDays) * 100))
    : null;

  const bestMs = Math.max(
    elapsedMs,
    ...streak.history.map((h) => Math.max(0, h.endedAt - h.startedAt))
  );
  const bestDays = Math.floor(bestMs / (24 * 60 * 60 * 1000));

  return (
    <div
      className={`tracker-card streak-card ${hasBg ? 'has-bg' : ''} ${
        isLimitExceeded ? 'is-limit-exceeded' : ''
      }`}
      onClick={() => onOpen(streak.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(streak.id);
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
            {streak.icon ? (
              <span className="note-card-emoji">{streak.icon}</span>
            ) : (
              <ShieldCheck size={16} strokeWidth={1.9} />
            )}
          </div>
          <h3 className="note-card-title">{streak.title}</h3>

          <div
            className="note-card-actions"
            onClick={(e) => e.stopPropagation()}
          >
            {streak.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`note-action-btn ${streak.pinnedToHome ? 'pinned' : ''}`}
                title={
                  streak.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(streak.id)}
              >
                <Home size={13} />
              </button>
            )}
            <button
              type="button"
              className={`note-action-btn ${streak.pinned ? 'pinned' : ''}`}
              title={streak.pinned ? 'Открепить' : 'Закрепить'}
              onClick={() => onTogglePin(streak.id)}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn"
              title="Фон виджета"
              onClick={() => onEditCover(streak)}
            >
              <ImageIcon size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn danger"
              title="Удалить счётчик"
              onClick={() => onDelete(streak.id)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="streak-body">
          <div
            className="streak-caption"
            style={isLimitExceeded ? { color: DANGER_RED } : undefined}
          >
            {isLimitExceeded ? (
              <>
                <AlertCircle
                  size={11}
                  style={{ display: 'inline', marginRight: 4, verticalAlign: '-1px' }}
                />
                Превышен лимит ({streak.goalDays} дн)
              </>
            ) : (
              'Прошло времени'
            )}
          </div>
          <div className="streak-elapsed" style={{ color: activeColor }}>
            {formatElapsedCompound(streak.startedAt, now)}
          </div>
        </div>

        {goalPct !== null && streak.goalDays && (
          <div className="streak-goal-wrap">
            <div className="streak-goal-bar">
              <div
                className="streak-goal-fill"
                style={{ width: `${goalPct}%`, backgroundColor: activeColor }}
              />
            </div>
            <span
              className="streak-goal-label"
              style={isLimitExceeded ? { color: DANGER_RED } : undefined}
            >
              {isLimitMode
                ? `${Math.floor(elapsedDays)} / ${streak.goalDays} дн · ${
                    isLimitExceeded ? 'превышено' : 'лимит'
                  }`
                : `${Math.floor(elapsedDays)} / ${streak.goalDays} дн · ${goalPct}%`}
            </span>
          </div>
        )}

        <div className="tracker-card-footer">
          <span className="tracker-footer-stat">
            <Clock size={12} />
            <span>Старт: {formatTrackerDateTime(streak.startedAt, now)}</span>
          </span>
          {streak.history.length > 0 && (
            <span className="tracker-footer-interval" title="Лучший результат">
              <Trophy size={11} style={{ display: 'inline', marginRight: 3 }} />
              {bestDays} дн
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
