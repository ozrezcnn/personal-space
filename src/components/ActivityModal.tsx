import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Eye,
  Image as ImageIcon,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { ActivityNode, FocusRule } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import {
  clearRecentTrackedApps,
  extractStableKeyword,
  isFocusMatched,
  shouldDefaultToKeywordRule,
  useFocusTrackerState,
} from '../utils/focusTracker';
import { pluralWithCount } from '../utils/plural';
import {
  formatDayKeyLabel,
  formatMonthKeyLabel,
  formatTimerClock,
  formatTotalWorkCompact,
  toLocalDateKey,
} from '../utils/relativeTime';
import type { ActivityPatch } from './ActivityCard';
import { DayBreakdownList } from './DayBreakdownList';

interface ActivityModalProps {
  activity: ActivityNode;
  onClose: () => void;
  onUpdate: (id: string, patch: ActivityPatch) => void;
  onEditCover: (activity: ActivityNode) => void;
  onTogglePinToIsland?: (id: string) => void;
}

const ACCENTS = ['#f87171', '#fb923c', '#a78bfa', '#60a5fa', '#34d399'];
const ICONS = ['🕳️', '📱', '📺', '🎮', '💬', '🌐', '⏳', '🔥'];

export const ActivityModal: React.FC<ActivityModalProps> = ({
  activity,
  onClose,
  onUpdate,
  onEditCover,
  onTogglePinToIsland,
}) => {
  const [title, setTitle] = useState(activity.title);
  const [historyTab, setHistoryTab] = useState<'days' | 'months'>('days');
  const [expandedDay, setExpandedDay] = useState<string | null>(() =>
    toLocalDateKey(Date.now())
  );
  const [expandedMonth, setExpandedMonth] = useState<string | null>(null);
  const [ruleProcInput, setRuleProcInput] = useState('');
  const [ruleKeywordInput, setRuleKeywordInput] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const resolvedCover = useResolvedImage(activity.coverImage);
  const focusTracker = useFocusTrackerState();

  const trackedApps = activity.trackedApps ?? [];
  const trackedRules = activity.trackedRules ?? [];
  const color = activity.accentColor || '#f87171';

  const isMatchedNow =
    activity.trackingEnabled &&
    (trackedApps.length > 0 || trackedRules.length > 0) &&
    isFocusMatched(focusTracker.current, trackedApps, trackedRules);

  useEffect(() => {
    const id = window.setInterval(
      () => setNow(Date.now()),
      isMatchedNow ? 1000 : 30_000
    );
    return () => window.clearInterval(id);
  }, [isMatchedNow]);

  useEffect(() => {
    if (!confirmReset) return;
    const id = window.setTimeout(() => setConfirmReset(false), 3000);
    return () => window.clearTimeout(id);
  }, [confirmReset]);

  const handleTitleBlur = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== activity.title) {
      onUpdate(activity.id, { title: trimmed });
    } else if (!trimmed) {
      setTitle(activity.title);
    }
  };

  const toggleTrackedApp = (procName: string) => {
    const lower = procName.toLowerCase();
    const exists = trackedApps.some((a) => a.toLowerCase() === lower);
    const next = exists
      ? trackedApps.filter((a) => a.toLowerCase() !== lower)
      : [...trackedApps, lower];
    onUpdate(activity.id, { trackedApps: next });
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    const proc = ruleProcInput.trim().toLowerCase() || undefined;
    const kw = ruleKeywordInput.trim() || undefined;
    if (!proc && !kw) return;

    if (proc && !kw) {
      if (!trackedApps.some((a) => a.toLowerCase() === proc)) {
        onUpdate(activity.id, { trackedApps: [...trackedApps, proc] });
      }
    } else {
      const newRule: FocusRule = {
        id: `ar-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        processName: proc,
        keyword: kw,
      };
      onUpdate(activity.id, { trackedRules: [...trackedRules, newRule] });
    }

    setRuleProcInput('');
    setRuleKeywordInput('');
  };

  const handleRemoveRule = (ruleId: string) => {
    onUpdate(activity.id, {
      trackedRules: trackedRules.filter((r) => r.id !== ruleId),
    });
  };

  const handleSmartToggleRecent = (app: (typeof focusTracker.recent)[number]) => {
    const useKeyword = shouldDefaultToKeywordRule(app);
    if (!useKeyword) {
      toggleTrackedApp(app.processName);
      return;
    }

    const kw = extractStableKeyword(app);
    if (!kw) {
      toggleTrackedApp(app.processName);
      return;
    }

    const procLower = app.processName.toLowerCase();
    const kwLower = kw.toLowerCase();

    const matchingRule = trackedRules.find(
      (r) =>
        (!r.processName || r.processName.toLowerCase() === procLower) &&
        r.keyword?.toLowerCase() === kwLower
    );

    if (matchingRule) {
      handleRemoveRule(matchingRule.id);
      return;
    }

    const nextTrackedApps = trackedApps.filter(
      (a) => a.toLowerCase() !== procLower
    );
    const newRule: FocusRule = {
      id: `ar-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      processName: procLower,
      keyword: kw,
    };
    const patch: ActivityPatch = {
      trackedRules: [...trackedRules, newRule],
    };
    if (nextTrackedApps.length !== trackedApps.length) {
      patch.trackedApps = nextTrackedApps;
    }
    onUpdate(activity.id, patch);
  };

  const handleResetAll = () => {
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

  const handleDeleteDay = (dateKey: string) => {
    const removedMs = activity.dailyMs[dateKey] ?? 0;
    const nextDaily = { ...activity.dailyMs };
    delete nextDaily[dateKey];
    const nextBreakdown = { ...(activity.dailyBreakdown ?? {}) };
    delete nextBreakdown[dateKey];
    onUpdate(activity.id, {
      dailyMs: nextDaily,
      dailyBreakdown: nextBreakdown,
      totalMs: Math.max(0, activity.totalMs - removedMs),
    });
  };

  const todayKey = toLocalDateKey(now);
  const currentMonthKey = todayKey.slice(0, 7);
  const todayMs = activity.dailyMs[todayKey] ?? 0;
  const currentMonthMs = Object.entries(activity.dailyMs).reduce(
    (sum, [key, ms]) => (key.startsWith(currentMonthKey) ? sum + ms : sum),
    0
  );

  const dailyGroups = useMemo(
    () =>
      Object.entries(activity.dailyMs)
        .filter(([, ms]) => ms > 0)
        .map(([dateKey, ms]) => ({ dateKey, ms }))
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
    [activity.dailyMs]
  );

  const monthlyGroups = useMemo(() => {
    const map = new Map<
      string,
      { monthKey: string; totalMs: number; days: { dateKey: string; ms: number }[] }
    >();
    for (const { dateKey, ms } of dailyGroups) {
      const monthKey = dateKey.slice(0, 7);
      const existing = map.get(monthKey);
      if (existing) {
        existing.totalMs += ms;
        existing.days.push({ dateKey, ms });
      } else {
        map.set(monthKey, {
          monthKey,
          totalMs: ms,
          days: [{ dateKey, ms }],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      b.monthKey.localeCompare(a.monthKey)
    );
  }, [dailyGroups]);

  const maxDayMs = useMemo(
    () => dailyGroups.reduce((m, g) => Math.max(m, g.ms), 1),
    [dailyGroups]
  );

  const maxMonthMs = useMemo(
    () => monthlyGroups.reduce((m, g) => Math.max(m, g.totalMs), 1),
    [monthlyGroups]
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card tracker-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        {resolvedCover && (
          <div className="tracker-modal-banner">
            <img src={resolvedCover} alt="" />
          </div>
        )}

        <div className="modal-header">
          <div className="tracker-modal-title-wrap">
            <span className="tracker-modal-emoji">{activity.icon || '🕳️'}</span>
            <input
              type="text"
              className="tracker-modal-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={handleTitleBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {onTogglePinToIsland && (
              <button
                type="button"
                className={`ghost-btn ${
                  activity.pinnedToIsland ? 'is-pinned' : ''
                }`}
                onClick={() => onTogglePinToIsland(activity.id)}
                title={
                  activity.pinnedToIsland
                    ? 'Убрать из Dynamic Island'
                    : 'Добавить в Dynamic Island'
                }
              >
                <PictureInPicture2 size={15} />
                <span>В Island</span>
              </button>
            )}
            <button
              type="button"
              className="ghost-btn"
              onClick={() => onEditCover(activity)}
              title="Фон виджета"
            >
              <ImageIcon size={16} />
            </button>
            <button type="button" className="icon-ghost-btn" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="pomo-summary-grid">
          <div className="pomo-summary-card">
            <span className="tracker-summary-label">Сегодня</span>
            <strong className="pomo-summary-val" style={{ color }}>
              {formatTimerClock(todayMs)}
            </strong>
          </div>
          <div className="pomo-summary-card">
            <span className="tracker-summary-label">За месяц</span>
            <strong className="pomo-summary-val">
              {formatTotalWorkCompact(currentMonthMs)}
            </strong>
          </div>
          <div className="pomo-summary-card">
            <span className="tracker-summary-label">Всего</span>
            <strong className="pomo-summary-val">
              {formatTotalWorkCompact(activity.totalMs)}
            </strong>
          </div>
        </div>

        <div className="tracker-modal-settings">
          <div className="tracker-icon-row">
            {ICONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={`tracker-icon-btn ${
                  activity.icon === emoji ? 'selected' : ''
                }`}
                onClick={() => onUpdate(activity.id, { icon: emoji })}
              >
                {emoji}
              </button>
            ))}
          </div>

          <div className="accent-dots-row">
            {ACCENTS.map((c) => (
              <button
                key={c}
                type="button"
                className={`accent-dot-btn ${
                  activity.accentColor === c ? 'selected' : ''
                }`}
                style={{ backgroundColor: c }}
                onClick={() => onUpdate(activity.id, { accentColor: c })}
              />
            ))}
          </div>
        </div>

        <div className="pomo-sound-box">
          <div className="pomo-sound-header">
            <span className="pomo-sound-title">
              <Eye size={14} />
              <span>Отслеживаемые окна и вкладки</span>
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {focusTracker.recent.length > 0 && (
                <button
                  type="button"
                  className="pomo-ctrl-btn"
                  onClick={() => clearRecentTrackedApps()}
                  title="Очистить историю недавних окон"
                >
                  <RotateCcw size={11} />
                </button>
              )}
              <button
                type="button"
                className={`pomo-ctrl-btn ${
                  activity.trackingEnabled ? 'is-on' : ''
                }`}
                onClick={() =>
                  onUpdate(activity.id, {
                    trackingEnabled: !activity.trackingEnabled,
                  })
                }
              >
                {activity.trackingEnabled ? (
                  <>
                    <Pause size={11} />
                    <span>Активен</span>
                  </>
                ) : (
                  <>
                    <Play size={11} />
                    <span>На паузе</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <span className="pomo-focus-hint">
            Пока открыто одно из выбранных приложений, вкладок или URL
            браузера, счётчик времени автоматически идёт.
          </span>

          {(trackedApps.length > 0 || trackedRules.length > 0) && (
            <div className="pomo-active-rules">
              {trackedApps.map((appName) => (
                <span key={appName} className="kanban-tag-chip">
                  <span>{appName}</span>
                  <button
                    type="button"
                    onClick={() => toggleTrackedApp(appName)}
                    title="Удалить правило"
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
              {trackedRules.map((rule) => (
                <span key={rule.id} className="kanban-tag-chip pomo-rule-chip">
                  <span>
                    {rule.processName || '*'} · {rule.keyword}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveRule(rule.id)}
                    title="Удалить правило"
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <form onSubmit={handleAddRule} className="pomo-rule-builder">
            <input
              type="text"
              className="text-input"
              value={ruleProcInput}
              onChange={(e) => setRuleProcInput(e.target.value)}
              placeholder="Процесс (необяз., напр. chrome.exe)"
            />
            <input
              type="text"
              className="text-input"
              value={ruleKeywordInput}
              onChange={(e) => setRuleKeywordInput(e.target.value)}
              placeholder="Ключевое слово / URL (напр. youtube.com)"
            />
            <button
              type="submit"
              className="ghost-btn"
              disabled={!ruleProcInput.trim() && !ruleKeywordInput.trim()}
              title="Добавить правило"
            >
              <Plus size={14} />
            </button>
          </form>

          {focusTracker.recent.length === 0 ? (
            <div className="pomo-focus-empty">
              {typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
                ? 'Переключитесь между окнами — здесь появятся последние 15 окон.'
                : 'Доступно в десктопном приложении Tauri.'}
            </div>
          ) : (
            <div className="pomo-apps-list">
              {focusTracker.recent.map((app, idx) => {
                const wholeProcChecked = trackedApps.some(
                  (a) => a.toLowerCase() === app.processName.toLowerCase()
                );
                const smartChecked = isFocusMatched(
                  app,
                  trackedApps,
                  trackedRules
                );
                const isCurrent =
                  focusTracker.current?.processName.toLowerCase() ===
                    app.processName.toLowerCase() &&
                  focusTracker.current?.title === app.title;
                const smartKw = shouldDefaultToKeywordRule(app)
                  ? extractStableKeyword(app)
                  : '';
                return (
                  <div
                    key={`${app.processName}-${app.title}-${idx}`}
                    className={`pomo-app-row ${smartChecked ? 'checked' : ''}`}
                  >
                    <button
                      type="button"
                      className="pomo-app-main-btn"
                      onClick={() => handleSmartToggleRecent(app)}
                      title={
                        smartKw
                          ? `Авто-правило: ${app.processName} · ${smartKw}`
                          : `Отслеживать ${app.processName}`
                      }
                    >
                      {smartChecked ? (
                        <CheckSquare size={14} className="pomo-app-check on" />
                      ) : (
                        <Square size={14} className="pomo-app-check" />
                      )}
                      <div className="pomo-app-info">
                        <span className="pomo-app-name">
                          {app.processName}
                          {smartKw && (
                            <span className="pomo-app-smart-kw">{smartKw}</span>
                          )}
                          {isCurrent && (
                            <span className="pomo-app-now">сейчас</span>
                          )}
                        </span>
                        {app.title && (
                          <span className="pomo-app-title">{app.title}</span>
                        )}
                        {app.url && (
                          <span className="pomo-app-url">{app.url}</span>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      className={`pomo-app-rule-btn ${
                        wholeProcChecked ? 'active' : ''
                      }`}
                      onClick={() => toggleTrackedApp(app.processName)}
                      title="Отслеживать весь процесс целиком"
                    >
                      Весь
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="tracker-history-section">
          <div className="tracker-history-header">
            <div className="pomo-history-tabs">
              <button
                type="button"
                className={`pomo-tab-btn ${
                  historyTab === 'days' ? 'active' : ''
                }`}
                onClick={() => setHistoryTab('days')}
              >
                По дням ({dailyGroups.length})
              </button>
              <button
                type="button"
                className={`pomo-tab-btn ${
                  historyTab === 'months' ? 'active' : ''
                }`}
                onClick={() => setHistoryTab('months')}
              >
                По месяцам ({monthlyGroups.length})
              </button>
            </div>

            {activity.totalMs > 0 && (
              <button
                type="button"
                className="pomo-ctrl-btn"
                style={
                  confirmReset
                    ? {
                        color: '#f87171',
                        borderColor: 'rgba(248, 113, 113, 0.5)',
                      }
                    : undefined
                }
                title="Сбросить всю статистику"
                onClick={handleResetAll}
              >
                <RotateCcw size={12} />
                <span>{confirmReset ? 'Точно сбросить?' : 'Сбросить'}</span>
              </button>
            )}
          </div>

          {historyTab === 'days' ? (
            dailyGroups.length === 0 ? (
              <div className="tracker-history-empty">
                Пока нет записанного времени. Выберите окна или сайты выше.
              </div>
            ) : (
              <div className="tracker-history-list">
                {dailyGroups.map((group) => {
                  const dayBreakdown = activity.dailyBreakdown?.[group.dateKey];
                  const hasBreakdown = Boolean(
                    dayBreakdown &&
                      Object.values(dayBreakdown).some((ms) => ms >= 1000)
                  );
                  const isExpanded = expandedDay === group.dateKey;
                  const pct = Math.max(
                    6,
                    Math.round((group.ms / maxDayMs) * 100)
                  );
                  return (
                    <div key={group.dateKey} className="pomo-day-group">
                      <div className="pomo-day-row">
                        <button
                          type="button"
                          className="pomo-day-left"
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            cursor: hasBreakdown ? 'pointer' : 'default',
                            color: 'inherit',
                          }}
                          onClick={() => {
                            if (!hasBreakdown) return;
                            setExpandedDay((prev) =>
                              prev === group.dateKey ? null : group.dateKey
                            );
                          }}
                        >
                          {hasBreakdown &&
                            (isExpanded ? (
                              <ChevronDown size={14} />
                            ) : (
                              <ChevronRight size={14} />
                            ))}
                          <span className="pomo-day-label">
                            {formatDayKeyLabel(group.dateKey, now)}
                          </span>
                        </button>
                        <div className="pomo-day-subright">
                          <span className="pomo-day-total" style={{ color }}>
                            {formatTimerClock(group.ms)}
                          </span>
                          <button
                            type="button"
                            className="note-action-btn danger"
                            title="Удалить день"
                            onClick={() => handleDeleteDay(group.dateKey)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      <div className="pomo-day-bar">
                        <div
                          className="pomo-day-bar-fill"
                          style={{ width: `${pct}%`, backgroundColor: color }}
                        />
                      </div>

                      {isExpanded && hasBreakdown && (
                        <div className="pomo-day-sublist">
                          <DayBreakdownList
                            breakdown={dayBreakdown}
                            totalMs={group.ms}
                            accentColor={color}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : monthlyGroups.length === 0 ? (
            <div className="tracker-history-empty">
              Пока нет данных по месяцам.
            </div>
          ) : (
            <div className="tracker-history-list">
              {monthlyGroups.map((group) => {
                const isExpanded = expandedMonth === group.monthKey;
                const pct = Math.max(
                  6,
                  Math.round((group.totalMs / maxMonthMs) * 100)
                );
                return (
                  <div key={group.monthKey} className="pomo-day-group">
                    <button
                      type="button"
                      className="pomo-day-row"
                      onClick={() =>
                        setExpandedMonth((prev) =>
                          prev === group.monthKey ? null : group.monthKey
                        )
                      }
                    >
                      <div className="pomo-day-left">
                        {isExpanded ? (
                          <ChevronDown size={14} />
                        ) : (
                          <ChevronRight size={14} />
                        )}
                        <span className="pomo-day-label">
                          {formatMonthKeyLabel(group.monthKey)}
                        </span>
                        <span className="pomo-day-sessions-count">
                          {pluralWithCount(group.days.length, [
                            'день',
                            'дня',
                            'дней',
                          ])}
                        </span>
                      </div>
                      <span className="pomo-day-total" style={{ color }}>
                        {formatTotalWorkCompact(group.totalMs)}
                      </span>
                    </button>

                    <div className="pomo-day-bar">
                      <div
                        className="pomo-day-bar-fill"
                        style={{ width: `${pct}%`, backgroundColor: color }}
                      />
                    </div>

                    {isExpanded && (
                      <div className="pomo-day-sublist">
                        {group.days.map((d) => (
                          <div key={d.dateKey} className="pomo-day-subrow">
                            <span>{formatDayKeyLabel(d.dateKey, now)}</span>
                            <div className="pomo-day-subright">
                              <strong>{formatTimerClock(d.ms)}</strong>
                              <button
                                type="button"
                                className="note-action-btn danger"
                                title="Удалить день"
                                onClick={() => handleDeleteDay(d.dateKey)}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
