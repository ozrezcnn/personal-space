import React, { useMemo, useState } from 'react';
import {
  AlarmClockCheck,
  BarChart3,
  BellRing,
  Check,
  Eye,
  Pencil,
  Plus,
  ShieldAlert,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActivityNode,
  DeadlineNode,
  PomodoroNode,
  ReminderNode,
  SpaceNode,
  TrackerNode,
} from '../types';
import { getPomodoroMetrics } from '../utils/pomodoroActions';
import {
  formatAppLimitLabel,
  getAppLimitKeywords,
  getAppLimits,
  getAppLimitTodayMs,
  getTodayGlobalAppUsage,
  removeAppLimit,
  setAppLimit,
  toggleAppLimit,
  updateAppLimit,
} from '../utils/globalAppUsage';
import {
  formatTimerClock,
  formatTotalWorkCompact,
  toLocalDateKey,
} from '../utils/relativeTime';
import { DayBreakdownList } from './DayBreakdownList';

interface DailySummaryModalProps {
  nodes: Record<string, SpaceNode>;
  onClose: () => void;
}

export const DailySummaryModal: React.FC<DailySummaryModalProps> = ({
  nodes,
  onClose,
}) => {
  const [now] = useState(() => Date.now());
  const todayKey = toLocalDateKey(now);
  const [limitsTick, setLimitsTick] = useState(0);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [limitLabelInput, setLimitLabelInput] = useState('');
  const [limitProcInput, setLimitProcInput] = useState('');
  const [limitKeywordInput, setLimitKeywordInput] = useState('');
  const [limitMinutesInput, setLimitMinutesInput] = useState('45');

  const summary = useMemo(() => {
    const all = Object.values(nodes);
    const pomodoros = all.filter((n): n is PomodoroNode => n.type === 'pomodoro');
    const activities = all.filter((n): n is ActivityNode => n.type === 'activity');
    const reminders = all.filter((n): n is ReminderNode => n.type === 'reminder');
    const deadlines = all.filter((n): n is DeadlineNode => n.type === 'deadline');
    const trackers = all.filter((n): n is TrackerNode => n.type === 'tracker');

    let totalFocusMs = 0;
    let focusSessionsCount = 0;
    const pomoRows = pomodoros
      .map((p) => {
        const metrics = getPomodoroMetrics(p, now);
        const completedToday = p.history.filter(
          (s) => s.kind === 'focus' && toLocalDateKey(s.endedAt) === todayKey
        );
        const completedMs = completedToday.reduce((s, x) => s + x.durationMs, 0);
        const liveMs = completedMs + (!metrics.isBreak ? metrics.currentElapsedMs : 0);
        totalFocusMs += liveMs;
        focusSessionsCount += completedToday.length;
        return {
          id: p.id,
          title: p.title,
          icon: p.icon || '🍅',
          color: p.accentColor || '#34d399',
          ms: liveMs,
          sessions: completedToday.length,
        };
      })
      .filter((r) => r.ms > 0)
      .sort((a, b) => b.ms - a.ms);

    let totalActivityMs = 0;
    const mergedBreakdown: Record<string, number> = {};
    const actRows = activities
      .map((a) => {
        const ms = a.dailyMs[todayKey] ?? 0;
        totalActivityMs += ms;
        const dayBd = a.dailyBreakdown?.[todayKey];
        if (dayBd) {
          for (const [label, bMs] of Object.entries(dayBd)) {
            mergedBreakdown[label] = (mergedBreakdown[label] ?? 0) + bMs;
          }
        }
        return {
          id: a.id,
          title: a.title,
          icon: a.icon || '👁️',
          color: a.accentColor || '#f87171',
          ms,
        };
      })
      .filter((r) => r.ms > 0)
      .sort((a, b) => b.ms - a.ms);

    // Also include focus breakdown if present
    for (const p of pomodoros) {
      const dayBd = p.dailyBreakdown?.[todayKey];
      if (dayBd) {
        for (const [label, bMs] of Object.entries(dayBd)) {
          mergedBreakdown[label] = (mergedBreakdown[label] ?? 0) + bMs;
        }
      }
    }

    const totalReminderConfirmations = reminders.reduce(
      (sum, r) => sum + (r.completedCount || 0),
      0
    );

    const completedDeadlinesToday = deadlines.reduce(
      (sum, d) =>
        sum +
        d.history.filter((h) => toLocalDateKey(h.completedAt) === todayKey).length,
      0
    );

    const trackerLogsToday = trackers.reduce(
      (sum, t) =>
        sum + t.entries.filter((e) => toLocalDateKey(e.timestamp) === todayKey).length,
      0
    );

    const dueTodayOrOverdue = deadlines.filter((d) => {
      const isOneOffDone = d.repeat === 'none' && Boolean(d.completedAt);
      return !isOneOffDone && (d.dueAt <= now || toLocalDateKey(d.dueAt) === todayKey);
    });

    const globalApps = getTodayGlobalAppUsage(now);
    const appLimits = getAppLimits();

    return {
      totalFocusMs,
      focusSessionsCount,
      pomoRows,
      totalActivityMs,
      actRows,
      mergedBreakdown,
      reminders,
      totalReminderConfirmations,
      completedDeadlinesToday,
      trackerLogsToday,
      dueTodayOrOverdue,
      globalApps,
      appLimits,
    };
  }, [nodes, now, todayKey, limitsTick]);

  const knownProcesses = Object.keys(summary.globalApps.breakdown).sort((a, b) =>
    a.localeCompare(b)
  );

  const resetLimitForm = () => {
    setEditingRuleId(null);
    setLimitLabelInput('');
    setLimitProcInput('');
    setLimitKeywordInput('');
    setLimitMinutesInput('45');
  };

  const handleAddLimit = (e: React.FormEvent) => {
    e.preventDefault();
    const proc = limitProcInput.trim() || undefined;
    const kw = limitKeywordInput.trim() || undefined;
    const lbl = limitLabelInput.trim() || undefined;
    const mins = Math.max(1, Number(limitMinutesInput) || 45);
    if (!proc && !kw) return;
    if (editingRuleId) {
      updateAppLimit(editingRuleId, proc, kw, mins, lbl);
    } else {
      setAppLimit(proc, kw, mins, lbl);
    }
    resetLimitForm();
    setLimitsTick((t) => t + 1);
  };

  const dateLabel = new Date(now).toLocaleDateString('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card widget-picker-modal"
        style={{ maxWidth: 'min(760px, 94vw)', maxHeight: '88vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BarChart3 size={20} style={{ color: 'var(--accent)' }} />
            <div>
              <h2 style={{ margin: 0 }}>Сводка дня</h2>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                {dateLabel}
              </span>
            </div>
          </div>
          <button type="button" className="icon-ghost-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="pomo-summary-grid" style={{ marginBottom: 16 }}>
          <div className="pomo-summary-card">
            <span className="tracker-summary-label">
              <Timer size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
              Фокус сегодня
            </span>
            <strong className="pomo-summary-val" style={{ color: '#34d399' }}>
              {formatTotalWorkCompact(summary.totalFocusMs)}
            </strong>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Сессий: {summary.focusSessionsCount}
            </span>
          </div>

          <div className="pomo-summary-card">
            <span className="tracker-summary-label">
              <Eye size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
              Активность
            </span>
            <strong className="pomo-summary-val" style={{ color: '#f87171' }}>
              {formatTotalWorkCompact(summary.totalActivityMs)}
            </strong>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Виджетов: {summary.actRows.length}
            </span>
          </div>

          <div className="pomo-summary-card">
            <span className="tracker-summary-label">
              <BellRing size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
              Напоминания
            </span>
            <strong className="pomo-summary-val" style={{ color: '#22d3ee' }}>
              {summary.totalReminderConfirmations}
            </strong>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Активных: {summary.reminders.filter((r) => r.enabled).length}
            </span>
          </div>

          <div className="pomo-summary-card">
            <span className="tracker-summary-label">
              <AlarmClockCheck size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
              События
            </span>
            <strong className="pomo-summary-val" style={{ color: '#60a5fa' }}>
              {summary.completedDeadlinesToday + summary.trackerLogsToday}
            </strong>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Дедлайны + даты
            </span>
          </div>
        </div>

        {summary.pomoRows.length > 0 && (
          <div className="tracker-modal-add-box" style={{ marginBottom: 12 }}>
            <div className="breakdown-title" style={{ marginBottom: 8 }}>
              Фокус по проектам
            </div>
            <div className="breakdown-list">
              {summary.pomoRows.map((row) => (
                <div key={row.id} className="breakdown-row">
                  <span className="breakdown-label">
                    {row.icon} {row.title}
                  </span>
                  <span className="breakdown-stats">
                    <strong className="breakdown-time" style={{ color: row.color }}>
                      {formatTotalWorkCompact(row.ms)}
                    </strong>
                    {row.sessions > 0 && (
                      <span className="breakdown-pct">{row.sessions} сес.</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {Object.keys(summary.globalApps.breakdown).length > 0 && (
          <div className="tracker-modal-add-box" style={{ marginBottom: 12 }}>
            <DayBreakdownList
              breakdown={summary.globalApps.breakdown}
              totalMs={summary.globalApps.totalMs}
              accentColor="#38bdf8"
              title={`Все приложения за сегодня (${formatTotalWorkCompact(summary.globalApps.totalMs)})`}
            />
          </div>
        )}

        <div className="tracker-modal-add-box" style={{ marginBottom: 12 }}>
          <div
            className="breakdown-title"
            style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <ShieldAlert size={14} style={{ color: '#fbbf24' }} />
            <span>Лимиты на приложения (в день)</span>
          </div>

          <form
            onSubmit={handleAddLimit}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}
          >
            <input
              type="text"
              className="text-input"
              style={{ flex: '1 1 130px' }}
              value={limitLabelInput}
              onChange={(e) => setLimitLabelInput(e.target.value)}
              placeholder="Группа (напр. Соцсети)"
            />
            <input
              type="text"
              list="daily-summary-proc-list"
              className="text-input"
              style={{ flex: '1 1 125px' }}
              value={limitProcInput}
              onChange={(e) => setLimitProcInput(e.target.value)}
              placeholder="Процесс (необяз.)"
            />
            <datalist id="daily-summary-proc-list">
              {knownProcesses.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
            <input
              type="text"
              className="text-input"
              style={{ flex: '2 1 200px' }}
              value={limitKeywordInput}
              onChange={(e) => setLimitKeywordInput(e.target.value)}
              placeholder="Ключи через запятую (tiktok.com, instagram.com)"
            />
            <input
              type="number"
              min={1}
              max={1440}
              className="text-input"
              style={{ width: 76 }}
              value={limitMinutesInput}
              onChange={(e) => setLimitMinutesInput(e.target.value)}
              title="Лимит в минутах"
            />
            <button
              type="submit"
              className="ghost-btn"
              disabled={!limitProcInput.trim() && !limitKeywordInput.trim()}
            >
              {editingRuleId ? <Check size={14} /> : <Plus size={14} />}
              <span>{editingRuleId ? 'Сохранить' : 'Лимит (мин)'}</span>
            </button>
            {editingRuleId && (
              <button
                type="button"
                className="icon-ghost-btn"
                onClick={resetLimitForm}
                title="Отменить редактирование"
              >
                <X size={14} />
              </button>
            )}
          </form>

          {summary.appLimits.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Лимиты не заданы. Можно указать группу (например <b>Соцсети</b>) и
              перечислить сайты через запятую (<code>tiktok.com, instagram.com</code>) —
              счётчик будет общим на всю группу.
            </div>
          ) : (
            <div className="breakdown-list">
              {summary.appLimits.map((rule) => {
                const usedMs = getAppLimitTodayMs(rule, now);
                const limitMs = rule.dailyLimitMinutes * 60_000;
                const pct = Math.min(100, Math.round((usedMs / limitMs) * 100));
                const exceeded = usedMs >= limitMs;
                const barColor = exceeded ? '#f87171' : '#fbbf24';
                const kws = getAppLimitKeywords(rule);
                const subDetails =
                  rule.label && (rule.processName || kws.length > 0)
                    ? [rule.processName, kws.join(', ')].filter(Boolean).join(' · ')
                    : null;
                return (
                  <div key={rule.id} className="breakdown-item">
                    <div className="breakdown-row">
                      <span
                        className="breakdown-label"
                        style={{ opacity: rule.enabled ? 1 : 0.5 }}
                        title={subDetails || undefined}
                      >
                        {formatAppLimitLabel(rule)}
                        {subDetails && (
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 6 }}>
                            ({subDetails})
                          </span>
                        )}
                      </span>
                      <span className="breakdown-stats">
                        <strong className="breakdown-time" style={{ color: barColor }}>
                          {formatTimerClock(usedMs)} / {rule.dailyLimitMinutes}м
                        </strong>
                        <button
                          type="button"
                          className="pomo-ctrl-btn"
                          style={{ height: 22, padding: '0 7px', fontSize: 11 }}
                          onClick={() => {
                            toggleAppLimit(rule.id);
                            setLimitsTick((t) => t + 1);
                          }}
                        >
                          {rule.enabled ? 'Вкл' : 'Выкл'}
                        </button>
                        <button
                          type="button"
                          className="icon-ghost-btn"
                          style={{ width: 22, height: 22 }}
                          title="Редактировать лимит"
                          onClick={() => {
                            setEditingRuleId(rule.id);
                            setLimitLabelInput(rule.label ?? '');
                            setLimitProcInput(rule.processName ?? '');
                            setLimitKeywordInput(kws.join(', '));
                            setLimitMinutesInput(String(rule.dailyLimitMinutes));
                          }}
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          className="icon-ghost-btn danger"
                          style={{ width: 22, height: 22 }}
                          title="Удалить лимит"
                          onClick={() => {
                            if (editingRuleId === rule.id) {
                              resetLimitForm();
                            }
                            removeAppLimit(rule.id);
                            setLimitsTick((t) => t + 1);
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </span>
                    </div>
                    <div className="breakdown-bar">
                      <div
                        className="breakdown-bar-fill"
                        style={{
                          width: `${Math.max(usedMs > 0 ? 3 : 0, pct)}%`,
                          backgroundColor: barColor,
                          opacity: rule.enabled ? 1 : 0.35,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {Object.keys(summary.mergedBreakdown).length > 0 && (
          <div className="tracker-modal-add-box" style={{ marginBottom: 12 }}>
            <DayBreakdownList
              breakdown={summary.mergedBreakdown}
              totalMs={Math.max(summary.totalActivityMs, summary.totalFocusMs)}
              accentColor="#f87171"
              title="Детально по правилам (сайты и окна)"
            />
          </div>
        )}

        {summary.reminders.length > 0 && (
          <div className="tracker-modal-add-box" style={{ marginBottom: 12 }}>
            <div className="breakdown-title" style={{ marginBottom: 8 }}>
              Напоминания
            </div>
            <div className="breakdown-list">
              {summary.reminders.map((r) => (
                <div key={r.id} className="breakdown-row">
                  <span className="breakdown-label">
                    {r.icon || '💧'} {r.title}
                  </span>
                  <span className="breakdown-stats">
                    <strong
                      className="breakdown-time"
                      style={{ color: r.accentColor || '#22d3ee' }}
                    >
                      {r.completedCount || 0} раз
                    </strong>
                    <span className="breakdown-pct">
                      каждые {r.intervalMinutes}м
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {summary.dueTodayOrOverdue.length > 0 && (
          <div className="tracker-modal-add-box">
            <div className="breakdown-title" style={{ marginBottom: 8 }}>
              Актуальные дедлайны ({summary.dueTodayOrOverdue.length})
            </div>
            <div className="breakdown-list">
              {summary.dueTodayOrOverdue.map((d) => (
                <div key={d.id} className="breakdown-row">
                  <span className="breakdown-label">
                    {d.icon || '📅'} {d.title}
                  </span>
                  <span className="breakdown-stats">
                    <span
                      className="breakdown-pct"
                      style={{ color: d.dueAt <= now ? '#f87171' : '#fbbf24' }}
                    >
                      {d.dueAt <= now ? 'Наступил / просрочен' : 'Сегодня'}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
