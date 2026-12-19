import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  Clock,
  History,
  Home,
  Image as ImageIcon,
  Pin,
  Trash2,
} from 'lucide-react';
import type { TrackerNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import {
  formatIntervalBetween,
  formatRelativeTime,
  formatTrackerDateTime,
} from '../utils/relativeTime';

interface TrackerCardProps {
  tracker: TrackerNode;
  pathLabel?: string;
  onOpen: (id: string) => void;
  onEditCover: (tracker: TrackerNode) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onDelete: (id: string) => void;
}

export const TrackerCard: React.FC<TrackerCardProps> = ({
  tracker,
  pathLabel,
  onOpen,
  onEditCover,
  onTogglePin,
  onTogglePinToHome,
  onDelete,
}) => {
  const [now, setNow] = useState(() => Date.now());
  const resolvedCover = useResolvedImage(tracker.coverImage);
  const hasBg = Boolean(resolvedCover);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const sorted = [...tracker.entries].sort((a, b) => b.timestamp - a.timestamp);
  const latest = sorted[0];
  const previous = sorted[1];
  const color = tracker.accentColor || 'var(--accent)';

  return (
    <div
      className={`tracker-card ${hasBg ? 'has-bg' : ''}`}
      onClick={() => onOpen(tracker.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(tracker.id);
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
          <div className="note-card-icon" style={{ color }}>
            {tracker.icon ? (
              <span className="note-card-emoji">{tracker.icon}</span>
            ) : (
              <CalendarClock size={16} strokeWidth={1.9} />
            )}
          </div>
          <h3 className="note-card-title">{tracker.title}</h3>

          <div
            className="note-card-actions"
            onClick={(e) => e.stopPropagation()}
          >
            {tracker.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`note-action-btn ${tracker.pinnedToHome ? 'pinned' : ''}`}
                title={
                  tracker.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(tracker.id)}
              >
                <Home size={13} />
              </button>
            )}
            <button
              type="button"
              className={`note-action-btn ${tracker.pinned ? 'pinned' : ''}`}
              title={tracker.pinned ? 'Открепить' : 'Закрепить'}
              onClick={() => onTogglePin(tracker.id)}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn"
              title="Фон виджета"
              onClick={() => onEditCover(tracker)}
            >
              <ImageIcon size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn danger"
              title="Удалить трекер"
              onClick={() => onDelete(tracker.id)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="tracker-hero">
          {latest ? (
            <>
              <div className="tracker-relative" style={{ color }}>
                {formatRelativeTime(latest.timestamp, now)}
              </div>
              <div className="tracker-date-pill">
                <Clock size={11} />
                <span>{formatTrackerDateTime(latest.timestamp, now)}</span>
              </div>
            </>
          ) : (
            <div className="tracker-empty-hero">Нет отметок</div>
          )}
        </div>

        {latest?.note && (
          <div className="tracker-card-note" title={latest.note}>
            {latest.note}
          </div>
        )}

        <div className="tracker-card-footer">
          <span className="tracker-footer-stat">
            <History size={12} />
            <span>
              {sorted.length > 0
                ? `Отметок: ${sorted.length}`
                : 'Нажмите, чтобы отметить'}
            </span>
          </span>
          {previous ? (
            <span className="tracker-footer-interval">
              Пред.: +{formatIntervalBetween(latest.timestamp, previous.timestamp)}
            </span>
          ) : latest ? (
            <span className="tracker-footer-interval">Первая отметка</span>
          ) : null}
        </div>
      </div>
    </div>
  );
};
