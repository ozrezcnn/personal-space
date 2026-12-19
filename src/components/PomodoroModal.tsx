import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Coffee,
  Eye,
  Image as ImageIcon,
  PictureInPicture2,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { FocusRule, PomodoroNode, PomodoroSession } from '../types';
import { useResolvedImage } from '../utils/blobStore';
import {
  clearRecentTrackedApps,
  extractStableKeyword,
  isFocusMatched,
  shouldDefaultToKeywordRule,
  useFocusTrackerState,
} from '../utils/focusTracker';
import {
  POMODORO_SOUND_OPTIONS,
  getPomodoroSoundSettings,
  playPomodoroSound,
  savePomodoroSoundSettings,
  type PomodoroSoundSettings,
} from '../utils/pomodoroSound';
import { pluralWithCount } from '../utils/plural';
import {
  formatDayKeyLabel,
  formatTimerClock,
  formatTotalWorkCompact,
  formatTrackerDateTime,
  toLocalDateKey,
} from '../utils/relativeTime';
import { DayBreakdownList } from './DayBreakdownList';

interface PomodoroModalProps {
  pomodoro: PomodoroNode;
  onClose: () => void;
  onUpdate: (
    id: string,
    patch: Partial<
      Pick<
        PomodoroNode,
        | 'title'
        | 'icon'
        | 'accentColor'
        | 'coverImage'
        | 'focusMinutes'
        | 'breakMinutes'
        | 'totalFocusMs'
        | 'history'
        | 'trackActiveApps'
        | 'trackedApps'
        | 'trackedRules'
        | 'dailyBreakdown'
      >
    >
  ) => void;
  onEditCover: (pomodoro: PomodoroNode) => void;
  onTogglePinToIsland?: (id: string) => void;
}

const ACCENTS = ['#34d399', '#60a5fa', '#f87171', '#a78bfa', '#f472b6'];
const ICONS = ['🍅', '⏱️', '🧠', '💻', '📚', '⚡', '☕', '🎧'];
const PRESETS = [
  { label: '25 / 5', focus: 25, rest: 5 },
  { label: '50 / 10', focus: 50, rest: 10 },
  { label: '90 / 15', focus: 90, rest: 15 },
];

export const PomodoroModal: React.FC<PomodoroModalProps> = ({
  pomodoro,
  onClose,
  onUpdate,
  onEditCover,
  onTogglePinToIsland,
}) => {
  const [title, setTitle] = useState(pomodoro.title);
  const [focusMin, setFocusMin] = useState(String(pomodoro.focusMinutes));
  const [breakMin, setBreakMin] = useState(String(pomodoro.breakMinutes));
  const [soundSettings, setSoundSettings] = useState<PomodoroSoundSettings>(
    () => getPomodoroSoundSettings()
  );
  const [historyTab, setHistoryTab] = useState<'days' | 'sessions'>('days');
  const [expandedDay, setExpandedDay] = useState<string | null>(() =>
    toLocalDateKey(Date.now())
  );
  const [ruleProcInput, setRuleProcInput] = useState('');
  const [ruleKeywordInput, setRuleKeywordInput] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const resolvedCover = useResolvedImage(pomodoro.coverImage);
  const focusTracker = useFocusTrackerState();

  const trackedApps = pomodoro.trackedApps ?? [];
  const trackedRules = pomodoro.trackedRules ?? [];
  const trackEnabled = Boolean(pomodoro.trackActiveApps);

  const toggleTrackedApp = (procName: string) => {
    const lower = procName.toLowerCase();
    const exists = trackedApps.some((a) => a.toLowerCase() === lower);
    const next = exists
      ? trackedApps.filter((a) => a.toLowerCase() !== lower)
      : [...trackedApps, lower];
    onUpdate(pomodoro.id, { trackedApps: next });
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    const proc = ruleProcInput.trim().toLowerCase() || undefined;
    const kw = ruleKeywordInput.trim() || undefined;
    if (!proc && !kw) return;

    if (proc && !kw) {
      if (!trackedApps.some((a) => a.toLowerCase() === proc)) {
        onUpdate(pomodoro.id, { trackedApps: [...trackedApps, proc] });
      }
    } else {
      const newRule: FocusRule = {
        id: `fr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        processName: proc,
        keyword: kw,
      };
      onUpdate(pomodoro.id, { trackedRules: [...trackedRules, newRule] });
    }

    setRuleProcInput('');
    setRuleKeywordInput('');
  };

  const handleRemoveRule = (ruleId: string) => {
    onUpdate(pomodoro.id, {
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

    // Check if an existing rule already covers this app+keyword
    const matchingRule = trackedRules.find(
      (r) =>
        (!r.processName || r.processName.toLowerCase() === procLower) &&
        r.keyword?.toLowerCase() === kwLower
    );

    if (matchingRule) {
      handleRemoveRule(matchingRule.id);
      return;
    }

    // If whole process was previously checked, replace it with this specific rule
    const nextTrackedApps = trackedApps.filter(
      (a) => a.toLowerCase() !== procLower
    );
    const newRule: FocusRule = {
      id: `fr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      processName: procLower,
      keyword: kw,
    };
    const patch: { trackedRules: FocusRule[]; trackedApps?: string[] } = {
      trackedRules: [...trackedRules, newRule],
    };
    if (nextTrackedApps.length !== trackedApps.length) {
      patch.trackedApps = nextTrackedApps;
    }
    onUpdate(pomodoro.id, patch);
  };

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const updateSoundSettings = (patch: Partial<PomodoroSoundSettings>) => {
    setSoundSettings((prev) => {
      const next = { ...prev, ...patch };
      savePomodoroSoundSettings(next);
      return next;
    });
  };

  const color = pomodoro.accentColor || 'var(--accent)';

  const handleTitleBlur = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== pomodoro.title) {
      onUpdate(pomodoro.id, { title: trimmed });
    } else if (!trimmed) {
      setTitle(pomodoro.title);
    }
  };

  const handleFocusBlur = () => {
    const num = Math.max(1, Math.min(240, Number(focusMin) || 25));
    setFocusMin(String(num));
    if (num !== pomodoro.focusMinutes) {
      onUpdate(pomodoro.id, { focusMinutes: num });
    }
  };

  const handleBreakBlur = () => {
    const num = Math.max(1, Math.min(120, Number(breakMin) || 5));
    setBreakMin(String(num));
    if (num !== pomodoro.breakMinutes) {
      onUpdate(pomodoro.id, { breakMinutes: num });
    }
  };

  const handleDeleteSession = (sessionId: string) => {
    const target = pomodoro.history.find((s) => s.id === sessionId);
    const subtract = target && target.kind === 'focus' ? target.durationMs : 0;
    onUpdate(pomodoro.id, {
      history: pomodoro.history.filter((s) => s.id !== sessionId),
      totalFocusMs: Math.max(0, pomodoro.totalFocusMs - subtract),
    });
  };

  const handleResetStats = () => {
    onUpdate(pomodoro.id, {
      totalFocusMs: 0,
      history: [],
      dailyBreakdown: {},
    });
  };

  const todayKey = toLocalDateKey(now);
  const liveFocusMs =
    pomodoro.mode === 'focus'
      ? pomodoro.accumulatedMs +
        (pomodoro.status === 'running' && pomodoro.runStartedAt
          ? Math.max(0, now - pomodoro.runStartedAt)
          : 0)
      : 0;

  const todayCompletedFocusMs = useMemo(
    () =>
      pomodoro.history
        .filter(
          (s) => s.kind === 'focus' && toLocalDateKey(s.endedAt) === todayKey
        )
        .reduce((sum, s) => sum + s.durationMs, 0),
    [pomodoro.history, todayKey]
  );

  const dailyGroups = useMemo(() => {
    const map = new Map<
      string,
      { dateKey: string; totalMs: number; sessions: PomodoroSession[] }
    >();
    for (const s of pomodoro.history) {
      if (s.kind !== 'focus') continue;
      const key = toLocalDateKey(s.endedAt);
      const existing = map.get(key);
      if (existing) {
        existing.totalMs += s.durationMs;
        existing.sessions.push(s);
      } else {
        map.set(key, { dateKey: key, totalMs: s.durationMs, sessions: [s] });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey)
    );
  }, [pomodoro.history]);

  const maxDayMs = useMemo(
    () => dailyGroups.reduce((m, g) => Math.max(m, g.totalMs), 1),
    [dailyGroups]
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
            <span className="tracker-modal-emoji">{pomodoro.icon || '🍅'}</span>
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
                  pomodoro.pinnedToIsland ? 'is-pinned' : ''
                }`}
                onClick={() => onTogglePinToIsland(pomodoro.id)}
                title={
                  pomodoro.pinnedToIsland
                    ? 'Убрать из Dynamic Island'
                    : 'Добавить в Dynamic Island'
                }
              >
                <PictureInPicture2 size={15} />
                <span>{pomodoro.pinnedToIsland ? 'В Island' : 'В Island'}</span>
              </button>
            )}
            <button
              type="button"
              className="ghost-btn"
              onClick={() => onEditCover(pomodoro)}
              title="Фон / баннер виджета"
            >
              <ImageIcon size={15} />
              <span>Баннер</span>
            </button>
            <button type="button" className="icon-ghost-btn" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="pomo-summary-grid">
          <div className="pomo-summary-card">
            <span className="streak-caption">Сегодня</span>
            <strong className="pomo-summary-val" style={{ color }}>
              {formatTotalWorkCompact(todayCompletedFocusMs + liveFocusMs)}
            </strong>
          </div>
          <div className="pomo-summary-card">
            <span className="streak-caption">Всего</span>
            <strong className="pomo-summary-val">
              {formatTotalWorkCompact(pomodoro.totalFocusMs + liveFocusMs)}
            </strong>
          </div>
          <div className="pomo-summary-card">
            <span className="streak-caption">Дней в работе</span>
            <strong className="pomo-summary-val">{dailyGroups.length}</strong>
          </div>
        </div>

        <div className="tracker-modal-customize">
          <div className="tracker-icon-row">
            {ICONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={`tracker-icon-btn ${
                  pomodoro.icon === emoji ? 'selected' : ''
                }`}
                onClick={() => onUpdate(pomodoro.id, { icon: emoji })}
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
                className={`accent-dot-btn ${color === c ? 'selected' : ''}`}
                style={{ backgroundColor: c }}
                onClick={() => onUpdate(pomodoro.id, { accentColor: c })}
              />
            ))}
          </div>
        </div>

        <div className="tracker-modal-add-box">
          <div className="tracker-mode-pills">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className={`tracker-pill-btn ${
                  pomodoro.focusMinutes === p.focus &&
                  pomodoro.breakMinutes === p.rest
                    ? 'active'
                    : ''
                }`}
                onClick={() => {
                  setFocusMin(String(p.focus));
                  setBreakMin(String(p.rest));
                  onUpdate(pomodoro.id, {
                    focusMinutes: p.focus,
                    breakMinutes: p.rest,
                  });
                }}
              >
                {p.label} мин
              </button>
            ))}
          </div>

          <div className="modal-two-col">
            <label className="field-label">
              <span>Цель работы (мин)</span>
              <input
                type="number"
                min={1}
                max={240}
                className="text-input"
                value={focusMin}
                onChange={(e) => setFocusMin(e.target.value)}
                onBlur={handleFocusBlur}
              />
            </label>
            <label className="field-label">
              <span>Перерыв (мин)</span>
              <input
                type="number"
                min={1}
                max={120}
                className="text-input"
                value={breakMin}
                onChange={(e) => setBreakMin(e.target.value)}
                onBlur={handleBreakBlur}
              />
            </label>
          </div>
        </div>

        <div className="tracker-modal-add-box pomo-sound-box">
          <div className="pomo-sound-header">
            <span className="pomo-sound-title">
              {soundSettings.enabled ? (
                <Volume2 size={14} />
              ) : (
                <VolumeX size={14} />
              )}
              <span>Звук (для всех таймеров)</span>
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="pomo-ctrl-btn"
                onClick={() =>
                  playPomodoroSound({ ...soundSettings, enabled: true })
                }
                title="Прослушать выбранный звук"
              >
                <Play size={12} />
                <span>Тест</span>
              </button>
              <button
                type="button"
                className={`pomo-ctrl-btn ${
                  soundSettings.enabled ? 'is-on' : ''
                }`}
                onClick={() =>
                  updateSoundSettings({ enabled: !soundSettings.enabled })
                }
              >
                {soundSettings.enabled ? 'Вкл' : 'Выкл'}
              </button>
            </div>
          </div>

          <div className="pomo-volume-row">
            <span className="pomo-volume-label">Громкость</span>
            <input
              type="range"
              min={0}
              max={100}
              className="pomo-volume-slider"
              value={soundSettings.volume}
              disabled={!soundSettings.enabled}
              onChange={(e) =>
                updateSoundSettings({ volume: Number(e.target.value) })
              }
            />
            <span className="pomo-volume-val">{soundSettings.volume}%</span>
          </div>

          <div className="pomo-sound-pills">
            {POMODORO_SOUND_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`tracker-pill-btn pomo-sound-pill ${
                  soundSettings.soundId === opt.id ? 'active' : ''
                }`}
                onClick={() => {
                  updateSoundSettings({ soundId: opt.id });
                  playPomodoroSound({
                    ...soundSettings,
                    soundId: opt.id,
                    enabled: true,
                  });
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="pomo-sound-checkbox">
            <input
              type="checkbox"
              checked={soundSettings.playOnFocusTarget}
              onChange={(e) =>
                updateSoundSettings({ playOnFocusTarget: e.target.checked })
              }
            />
            <span>Сигнал при достижении цели работы</span>
          </label>
        </div>

        <div className="tracker-modal-add-box pomo-sound-box">
          <div className="pomo-sound-header">
            <span className="pomo-sound-title">
              <Eye size={14} />
              <span>Трекинг активных приложений</span>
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
                className={`pomo-ctrl-btn ${trackEnabled ? 'is-on' : ''}`}
                onClick={() =>
                  onUpdate(pomodoro.id, { trackActiveApps: !trackEnabled })
                }
              >
                {trackEnabled ? 'Вкл' : 'Выкл'}
              </button>
            </div>
          </div>

          <span className="pomo-focus-hint">
            Учитывает активный процесс, частичное совпадение в заголовке окна
            (например, <code>Roman Amazon</code>) или URL браузера (например,{' '}
            <code>youtube.com</code>, <code>localhost:5173</code>).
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
              placeholder="Процесс (необяз., напр. telegram.exe)"
            />
            <input
              type="text"
              className="text-input"
              value={ruleKeywordInput}
              onChange={(e) => setRuleKeywordInput(e.target.value)}
              placeholder="Ключевое слово / URL (напр. Roman Amazon)"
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
                  historyTab === 'sessions' ? 'active' : ''
                }`}
                onClick={() => setHistoryTab('sessions')}
              >
                Все сессии ({pomodoro.history.length})
              </button>
            </div>

            {pomodoro.history.length > 0 && (
              <button
                type="button"
                className="note-action-btn danger"
                title="Очистить статистику"
                onClick={handleResetStats}
              >
                <RotateCcw size={12} />
              </button>
            )}
          </div>

          {historyTab === 'days' ? (
            dailyGroups.length === 0 ? (
              <div className="tracker-history-empty">
                Пока нет завершённых рабочих сессий. Нажмите «Завершить» после работы.
              </div>
            ) : (
              <div className="tracker-history-list">
                {dailyGroups.map((group) => {
                  const isExpanded = expandedDay === group.dateKey;
                  const pct = Math.max(
                    6,
                    Math.round((group.totalMs / maxDayMs) * 100)
                  );
                  return (
                    <div key={group.dateKey} className="pomo-day-group">
                      <button
                        type="button"
                        className="pomo-day-row"
                        onClick={() =>
                          setExpandedDay((prev) =>
                            prev === group.dateKey ? null : group.dateKey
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
                            {formatDayKeyLabel(group.dateKey, now)}
                          </span>
                          <span className="pomo-day-sessions-count">
                            {pluralWithCount(group.sessions.length, [
                              'сессия',
                              'сессии',
                              'сессий',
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
                          <DayBreakdownList
                            breakdown={pomodoro.dailyBreakdown?.[group.dateKey]}
                            totalMs={group.totalMs}
                            accentColor={color}
                            title="Приложения и вкладки"
                          />
                          {group.sessions.map((s) => (
                            <div key={s.id} className="pomo-day-subrow">
                              <span>
                                {new Date(s.startedAt).toLocaleTimeString(
                                  'ru-RU',
                                  { hour: '2-digit', minute: '2-digit' }
                                )}{' '}
                                –{' '}
                                {new Date(s.endedAt).toLocaleTimeString(
                                  'ru-RU',
                                  { hour: '2-digit', minute: '2-digit' }
                                )}
                              </span>
                              <div className="pomo-day-subright">
                                <strong>{formatTimerClock(s.durationMs)}</strong>
                                <button
                                  type="button"
                                  className="note-action-btn danger"
                                  title="Удалить сессию"
                                  onClick={() => handleDeleteSession(s.id)}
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
            )
          ) : pomodoro.history.length === 0 ? (
            <div className="tracker-history-empty">
              Сессий пока нет. Запустите таймер прямо на карточке.
            </div>
          ) : (
            <div className="tracker-history-list">
              {pomodoro.history.map((session) => (
                <div key={session.id} className="tracker-history-row">
                  <div className="tracker-history-main">
                    <span
                      className="tracker-history-rel"
                      style={{
                        color: session.kind === 'break' ? '#fb923c' : color,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      {session.kind === 'break' ? (
                        <Coffee size={13} />
                      ) : (
                        <Timer size={13} />
                      )}
                      <span>
                        {session.kind === 'break' ? 'Отдых' : 'Работа'} ·{' '}
                        {formatTimerClock(session.durationMs)}
                      </span>
                    </span>
                    <span className="tracker-history-date">
                      {formatTrackerDateTime(session.endedAt, now)}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="note-action-btn danger"
                    title="Удалить сессию"
                    onClick={() => handleDeleteSession(session.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
