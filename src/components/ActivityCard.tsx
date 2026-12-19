import React, { useEffect, useState } from 'react';
import {
  Activity,
  Home,
  Image as ImageIcon,
  Pause,
  PictureInPicture2,
  Pin,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { ActivityNode } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import { isFocusMatched, useFocusTrackerState } from '../utils/focusTracker';
import {
  formatTimerClock,
  formatTotalWorkCompact,
  toLocalDateKey,
} from '../utils/relativeTime';

export type ActivityPatch = Partial<
  Pick<
    ActivityNode,
    | 'title'
    | 'icon'
    | 'accentColor'
    | 'coverImage'
    | 'trackingEnabled'
    | 'trackedApps'
    | 'trackedRules'
    | 'totalMs'
    | 'dailyMs'
    | 'dailyBreakdown'
    | 'lastResetAt'
  >
>;

interface ActivityCardProps {
  activity: ActivityNode;
  pathLabel?: string;
  onOpen: (id: string) => void;
  onUpdate: (id: string, patch: ActivityPatch) => void;
  onEditCover: (activity: ActivityNode) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onTogglePinToIsland?: (id: string) => void;
  onDelete: (id: string) => void;
}

export const ActivityCard: React.FC<ActivityCardProps> = ({
  activity,
  pathLabel,
  onOpen,
  onUpdate,
  onEditCover,
  onTogglePin,
  onTogglePinToHome,
  onTogglePinToIsland,
  onDelete,
}) => {
  const [now, setNow] = useState(() => Date.now());
  const [confirmReset, setConfirmReset] = useState(false);
  const resolvedCover = useResolvedImage(activity.coverImage);
  const hasBg = Boolean(resolvedCover);
  const focusTracker = useFocusTrackerState();

  const hasRules =
    activity.trackedApps.length > 0 || activity.trackedRules.length > 0;
  const isMatchedNow =
    activity.trackingEnabled &&
    hasRules &&
    isFocusMatched(
      focusTracker.current,
      activity.trackedApps,
      activity.trackedRules
    );

  useEffect(() => {
    if (!confirmReset) return;
    const id = window.setTimeout(() => setConfirmReset(false), 3000);
    return () => window.clearTimeout(id);
  }, [confirmReset]);

  useEffect(() => {
    const id = window.setInterval(
      () => setNow(Date.now()),
      isMatchedNow ? 1000 : 30_000
    );
    return () => window.clearInterval(id);
  }, [isMatchedNow]);

  const todayKey = toLocalDateKey(now);
  const monthPrefix = todayKey.slice(0, 7);
  const todayMs = activity.dailyMs[todayKey] ?? 0;
  const monthMs = Object.entries(activity.dailyMs).reduce(
    (sum, [key, ms]) => (key.startsWith(monthPrefix) ? sum + ms : sum),
    0
  );

  const color = activity.accentColor || '#f87171';

  const statusLabel = !activity.trackingEnabled
    ? 'На паузе'
    : !hasRules
      ? 'Нет правил'
      : isMatchedNow
        ? 'Идёт сейчас'
        : 'Ожидание';

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    onUpdate(activity.id, {
      totalMs: 0,
      dailyMs: {},
      dailyBreakdown: {},
      lastResetAt: Date.now(),
    });
  };

  return (
    <div
      className={`tracker-card pomo-card ${hasBg ? 'has-bg' : ''}`}
      onClick={() => onOpen(activity.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(activity.id);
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
            {activity.icon ? (
              <span className="note-card-emoji">{activity.icon}</span>
            ) : (
              <Activity size={16} strokeWidth={1.9} />
            )}
          </div>
          <h3 className="note-card-title">{activity.title}</h3>

          <div
            className="note-card-actions"
            onClick={(e) => e.stopPropagation()}
          >
            {onTogglePinToIsland && (
              <button
                type="button"
                className={`note-action-btn ${
                  activity.pinnedToIsland ? 'pinned' : ''
                }`}
                title={
                  activity.pinnedToIsland
                    ? 'Убрать из Dynamic Island'
                    : 'Добавить в Dynamic Island'
                }
                onClick={() => onTogglePinToIsland(activity.id)}
              >
                <PictureInPicture2 size={13} />
              </button>
            )}
            {activity.parentId !== null && onTogglePinToHome && (
              <button
                type="button"
                className={`note-action-btn ${
                  activity.pinnedToHome ? 'pinned' : ''
                }`}
                title={
                  activity.pinnedToHome
                    ? 'Убрать с главного экрана'
                    : 'Закрепить на главном экране'
                }
                onClick={() => onTogglePinToHome(activity.id)}
              >
                <Home size={13} />
              </button>
            )}
            <button
              type="button"
              className={`note-action-btn ${activity.pinned ? 'pinned' : ''}`}
              title={activity.pinned ? 'Открепить' : 'Закрепить'}
              onClick={() => onTogglePin(activity.id)}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn"
              title="Фон виджета"
              onClick={() => onEditCover(activity)}
            >
              <ImageIcon size={13} />
            </button>
            <button
              type="button"
              className="note-action-btn danger"
              title="Удалить трекер"
              onClick={() => onDelete(activity.id)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="pomo-status-row">
          <span
            className={`pomo-status-pill ${isMatchedNow ? 'running' : ''}`}
            style={
              isMatchedNow
                ? {
                    color,
                    borderColor: `${color}55`,
                    background: `${color}18`,
                  }
                : undefined
            }
          >
            {statusLabel}
          </span>

          <div className="pomo-totals-wrap">
            <span className="pomo-total-badge" title="За текущий месяц">
              Месяц: <strong>{formatTotalWorkCompact(monthMs)}</strong>
            </span>
            <span className="pomo-total-badge" title="За всё время">
              Всего: <strong>{formatTotalWorkCompact(activity.totalMs)}</strong>
            </span>
          </div>
        </div>

        <div className="pomo-timer-block">
          <div className="pomo-clock-row">
            <span className="pomo-clock" style={{ color }}>
              {formatTimerClock(todayMs)}
            </span>
            <span className="pomo-clock-sub">
              {isMatchedNow && focusTracker.current
                ? focusTracker.current.processName
                : 'сегодня'}
            </span>
          </div>
        </div>

        <div className="pomo-controls" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className={`pomo-ctrl-btn ${!activity.trackingEnabled ? 'primary' : ''}`}
            style={
              !activity.trackingEnabled
                ? { color, borderColor: `${color}55` }
                : undefined
            }
            onClick={() =>
              onUpdate(activity.id, {
                trackingEnabled: !activity.trackingEnabled,
              })
            }
          >
            {activity.trackingEnabled ? (
              <>
                <Pause size={13} />
                <span>Пауза</span>
              </>
            ) : (
              <>
                <Play size={13} />
                <span>Следить</span>
              </>
            )}
          </button>

          <button
            type="button"
            className={`pomo-ctrl-btn ${confirmReset ? 'danger' : ''}`}
            style={
              confirmReset
                ? {
                    color: '#f87171',
                    borderColor: 'rgba(248, 113, 113, 0.5)',
                  }
                : undefined
            }
            onClick={handleReset}
            title="Сбросить накопленное время"
          >
            <RotateCcw size={13} />
            <span>{confirmReset ? 'Точно?' : 'Сбросить'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
