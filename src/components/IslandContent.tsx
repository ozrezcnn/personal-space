import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BellRing,
  Check,
  ChevronUp,
  Coffee,
  Copy,
  CornerDownLeft,
  Droplets,
  ExternalLink,
  Hourglass,
  LocateFixed,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Timer,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  fetchOllamaModels,
  loadOllamaConfig,
  saveOllamaConfig,
  streamOllamaChat,
  type OllamaConfig,
} from '../utils/ollamaClient';
import type {
  ActivityNode,
  CounterNode,
  PomodoroNode,
  ReminderNode,
  TimerNode,
} from '../types';
import type { ActivityPatch } from './ActivityCard';
import type { CounterPatch } from './CounterCard';
import { isFocusMatched, useFocusTrackerState } from '../utils/focusTracker';
import {
  checkPomodoroTickCompletion,
  createEndBreakPatch,
  createFinishFocusPatch,
  createPausePatch,
  createStartBreakPatch,
  createStartPatch,
  getPomodoroMetrics,
  type PomodoroPatch,
} from '../utils/pomodoroActions';
import {
  checkTimerTickCompletion,
  createTimerDismissAlarmPatch,
  createTimerPausePatch,
  createTimerResetPatch,
  createTimerStartPatch,
  getTimerMetrics,
  type TimerPatch,
} from '../utils/timerActions';
import {
  createReminderConfirmPatch,
  createReminderResetPatch,
  getReminderMetrics,
  type ReminderPatch,
} from '../utils/reminderActions';
import {
  formatTimerClock,
  formatTotalWorkCompact,
  toLocalDateKey,
} from '../utils/relativeTime';

export interface QuickTimerState {
  targetMs: number;
  accumulatedMs: number;
  runStartedAt?: number;
  status: 'running' | 'paused' | 'alarming';
}

export interface AppLimitAlertInfo {
  ruleId: string;
  processName?: string;
  keyword?: string;
  keywords?: string[];
  label: string;
  limitMinutes: number;
  usedMs: number;
  dismissible?: boolean;
}

export type IslandItem =
  | PomodoroNode
  | ActivityNode
  | TimerNode
  | ReminderNode
  | CounterNode;

const BREAK_ORANGE = '#fb923c';

interface IslandContentProps {
  items: IslandItem[];
  expanded: boolean;
  isVertical: boolean;
  suppressClickRef: React.MutableRefObject<boolean>;
  hasSavedPos: boolean;
  getPathLabel: (item: IslandItem) => string | undefined;
  onExpand: () => void;
  onCollapse: () => void;
  onPointerDown: (e: React.PointerEvent) => void;
  onResetPosition: () => void;
  onUpdatePomodoro: (id: string, patch: PomodoroPatch) => void;
  onUpdateActivity: (id: string, patch: ActivityPatch) => void;
  onUpdateTimer: (id: string, patch: TimerPatch) => void;
  onUpdateReminder: (id: string, patch: ReminderPatch) => void;
  onUpdateCounter: (id: string, patch: CounterPatch) => void;
  appLimitAlert?: AppLimitAlertInfo | null;
  onDismissAppLimitAlert?: () => void;
  quickTimer?: QuickTimerState | null;
  onChangeQuickTimer?: (next: QuickTimerState | null) => void;
  aiOpen?: boolean;
  onOpenAi?: () => void;
  onCloseAi?: () => void;
  aiFocusTick?: number;
  aiSelectionEvent?: { text: string; seq: number; autoApply?: boolean } | null;
  onApplyToWindow?: (text: string) => Promise<void> | void;
  onRequestWindowFocus?: () => void;
  onAiPanelStateChange?: (state: {
    hasResponse: boolean;
    settingsOpen: boolean;
    hasSource: boolean;
  }) => void;
  onOpenItem: (id: string) => void;
  onUnpinFromIsland: (id: string) => void;
}

export const IslandContent: React.FC<IslandContentProps> = ({
  items,
  expanded,
  isVertical,
  suppressClickRef,
  hasSavedPos,
  getPathLabel,
  onExpand,
  onCollapse,
  onPointerDown,
  onResetPosition,
  onUpdatePomodoro,
  onUpdateActivity,
  onUpdateTimer,
  onUpdateReminder,
  onUpdateCounter,
  appLimitAlert,
  onDismissAppLimitAlert,
  quickTimer,
  onChangeQuickTimer,
  aiOpen,
  onOpenAi,
  onCloseAi,
  aiFocusTick,
  aiSelectionEvent,
  onApplyToWindow,
  onRequestWindowFocus,
  onAiPanelStateChange,
  onOpenItem,
  onUnpinFromIsland,
}) => {
  const [customQuickMin, setCustomQuickMin] = useState(10);
  const [aiConfig, setAiConfig] = useState<OllamaConfig>(() => loadOllamaConfig());
  const [aiModelDraft, setAiModelDraft] = useState(() => loadOllamaConfig().model);
  const [aiUrlDraft, setAiUrlDraft] = useState(() => loadOllamaConfig().baseUrl);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiSourceText, setAiSourceText] = useState('');
  const [aiAutoApply, setAiAutoApply] = useState(false);
  const [aiSentPrompt, setAiSentPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiStreaming, setAiStreaming] = useState(false);
  const [aiCopied, setAiCopied] = useState(false);
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);
  const [aiModels, setAiModels] = useState<string[]>([]);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiInputRef = useRef<HTMLInputElement>(null);
  const aiResponseRef = useRef<HTMLDivElement>(null);
  const [selectedPomodoroId, setSelectedPomodoroId] = useState<string | null>(
    null
  );
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(
    null
  );
  const [selectedTimerId, setSelectedTimerId] = useState<string | null>(null);
  const [selectedReminderId, setSelectedReminderId] = useState<string | null>(
    null
  );
  const [selectedCounterId, setSelectedCounterId] = useState<string | null>(
    null
  );
  const [counterPopups, setCounterPopups] = useState<
    { key: number; label: string; color: string }[]
  >([]);
  const popupSeqRef = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  const focusNotifiedIdsRef = useRef<Set<string>>(new Set());
  const timerNotifiedIdsRef = useRef<Set<string>>(new Set());
  const focusTracker = useFocusTrackerState();

  const hasAiResponseBox = Boolean(aiResponse || aiError || aiStreaming);

  useEffect(() => {
    onAiPanelStateChange?.({
      hasResponse: hasAiResponseBox,
      settingsOpen: aiSettingsOpen,
      hasSource: Boolean(aiSourceText),
    });
  }, [hasAiResponseBox, aiSettingsOpen, aiSourceText, onAiPanelStateChange]);

  useEffect(() => {
    if (!aiSelectionEvent) return;
    aiAbortRef.current?.abort();
    setAiStreaming(false);
    setAiSourceText(aiSelectionEvent.text.trim());
    setAiAutoApply(Boolean(aiSelectionEvent.autoApply));
    setAiSentPrompt('');
    setAiResponse('');
    setAiError(null);
    setAiCopied(false);
  }, [aiSelectionEvent]);

  useEffect(() => {
    if (!expanded || !aiOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCollapse();
      } else if (
        e.key === 'Enter' &&
        (e.ctrlKey || e.metaKey) &&
        aiResponse &&
        !aiStreaming &&
        onApplyToWindow
      ) {
        e.preventDefault();
        void onApplyToWindow(aiResponse);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded, aiOpen, aiResponse, aiStreaming, onCollapse, onApplyToWindow]);

  useEffect(() => {
    if (!expanded || !aiFocusTick) return;
    const t = window.setTimeout(() => {
      aiInputRef.current?.focus();
    }, 45);
    return () => window.clearTimeout(t);
  }, [expanded, aiFocusTick]);

  useEffect(() => {
    if (aiResponseRef.current && aiStreaming) {
      aiResponseRef.current.scrollTop = aiResponseRef.current.scrollHeight;
    }
  }, [aiResponse, aiStreaming]);

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
    };
  }, []);

  const stopAiStream = () => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setAiStreaming(false);
  };

  const clearAiResponse = () => {
    stopAiStream();
    setAiSentPrompt('');
    setAiAutoApply(false);
    setAiResponse('');
    setAiError(null);
    setAiCopied(false);
  };

  const submitAiPrompt = async (overrideText?: string) => {
    const promptText = (overrideText ?? aiPrompt).trim();
    if (!promptText) return;
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setAiPrompt('');
    setAiSentPrompt(promptText);
    setAiResponse('');
    setAiError(null);
    setAiCopied(false);
    setAiStreaming(true);

    let fullText = '';
    try {
      const hasSource = Boolean(aiSourceText.trim());
      await streamOllamaChat({
        baseUrl: aiConfig.baseUrl,
        model: aiConfig.model,
        messages: [
          {
            role: 'system',
            content: hasSource
              ? 'Ты точный редактор текста. Выполни инструкцию пользователя над приложенным текстом и верни ТОЛЬКО готовый отредактированный текст без пояснений, вводных слов и обрамляющих кавычек.'
              : 'Ты компактный ИИ-ассистент внутри Dynamic Island. Отвечай кратко, структурированно и на языке запроса.',
          },
          {
            role: 'user',
            content: hasSource
              ? `Инструкция: ${promptText}\n\nТекст:\n${aiSourceText}`
              : promptText,
          },
        ],
        signal: controller.signal,
        onToken: (delta) => {
          fullText += delta;
          setAiResponse((prev) => prev + delta);
        },
      });
      if (aiAutoApply && fullText.trim() && onApplyToWindow) {
        setAiSourceText('');
        setAiAutoApply(false);
        setAiSentPrompt('');
        setAiResponse('');
        await onApplyToWindow(fullText.trim());
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setAiError(err instanceof Error ? err.message : 'Ошибка запроса к Ollama');
      }
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
      }
      setAiStreaming(false);
    }
  };

  const toggleAiSettings = async () => {
    const next = !aiSettingsOpen;
    setAiSettingsOpen(next);
    if (next) {
      setAiModelDraft(aiConfig.model);
      setAiUrlDraft(aiConfig.baseUrl);
      try {
        const list = await fetchOllamaModels(aiConfig.baseUrl);
        setAiModels(list);
      } catch {
        setAiModels([]);
      }
    }
  };

  const saveAiSettings = () => {
    const saved = saveOllamaConfig({
      baseUrl: aiUrlDraft,
      model: aiModelDraft,
    });
    setAiConfig(saved);
    setAiSettingsOpen(false);
  };

  const pomodoros = items.filter((i): i is PomodoroNode => i.type === 'pomodoro');
  const activities = items.filter((i): i is ActivityNode => i.type === 'activity');
  const timers = items.filter((i): i is TimerNode => i.type === 'timer');
  const reminders = items.filter((i): i is ReminderNode => i.type === 'reminder');
  const counters = items.filter((i): i is CounterNode => i.type === 'counter');

  const activePomodoro =
    pomodoros.find((i) => i.id === selectedPomodoroId) ||
    pomodoros.find((i) => i.status === 'running') ||
    pomodoros[0] ||
    null;

  const isActivityMatched = (act: ActivityNode) => {
    const hasRules = act.trackedApps.length > 0 || act.trackedRules.length > 0;
    return (
      act.trackingEnabled &&
      hasRules &&
      isFocusMatched(focusTracker.current, act.trackedApps, act.trackedRules)
    );
  };

  const activeActivity =
    activities.find((i) => i.id === selectedActivityId) ||
    activities.find((i) => isActivityMatched(i)) ||
    activities[0] ||
    null;

  const activeTimer =
    timers.find((i) => i.id === selectedTimerId) ||
    timers.find((i) => Boolean(i.isAlarming)) ||
    timers.find((i) => i.status === 'running') ||
    timers[0] ||
    null;

  const activeReminder =
    reminders.find((i) => i.id === selectedReminderId) ||
    reminders.find((i) => Boolean(i.isAlarming)) ||
    reminders.find((i) => i.enabled) ||
    reminders[0] ||
    null;

  const activeCounter =
    counters.find((i) => i.id === selectedCounterId) ||
    counters.find((i) => Boolean(i.reminderAlarming)) ||
    counters[0] ||
    null;

  const activeTypeCount =
    (activePomodoro ? 1 : 0) +
    (activeActivity ? 1 : 0) +
    (activeTimer ? 1 : 0) +
    (activeReminder ? 1 : 0) +
    (activeCounter ? 1 : 0) +
    (quickTimer ? 1 : 0);
  const isCombo = activeTypeCount > 1;

  const hasAnyPomodoroRunning = pomodoros.some((p) => p.status === 'running');
  const hasAnyTimerRunning = timers.some((t) => t.status === 'running');
  const hasQuickTimerRunning = quickTimer?.status === 'running';

  useEffect(() => {
    if (!hasAnyPomodoroRunning && !hasAnyTimerRunning && !hasQuickTimerRunning) {
      return;
    }
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      for (const item of pomodoros) {
        checkPomodoroTickCompletion(
          item,
          t,
          focusNotifiedIdsRef.current,
          onUpdatePomodoro
        );
      }
      for (const item of timers) {
        checkTimerTickCompletion(
          item,
          t,
          timerNotifiedIdsRef.current,
          onUpdateTimer
        );
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [
    hasAnyPomodoroRunning,
    hasAnyTimerRunning,
    hasQuickTimerRunning,
    pomodoros,
    timers,
    onUpdatePomodoro,
    onUpdateTimer,
  ]);

  const todayKey = toLocalDateKey(now);

  // Pomodoro computed metrics
  const pomoMetrics = activePomodoro
    ? getPomodoroMetrics(activePomodoro, now)
    : null;
  const pomoIsRunning = pomoMetrics?.isRunning ?? false;
  const pomoIsBreak = pomoMetrics?.isBreak ?? false;
  const pomoFocusColor = activePomodoro?.accentColor || '#34d399';
  const pomoActiveColor = pomoIsBreak ? BREAK_ORANGE : pomoFocusColor;
  const pomoClockStr = pomoMetrics
    ? pomoIsBreak
      ? formatTimerClock(pomoMetrics.remainingBreakMs)
      : formatTimerClock(pomoMetrics.currentElapsedMs)
    : '00:00';
  const pomoProgressPct = pomoMetrics
    ? pomoIsBreak
      ? Math.min(
          100,
          Math.round(
            (pomoMetrics.remainingBreakMs / pomoMetrics.breakTargetMs) * 100
          )
        )
      : Math.min(
          100,
          Math.round(
            (pomoMetrics.currentElapsedMs / pomoMetrics.focusTargetMs) * 100
          )
        )
    : 0;
  const pomoTodayCompletedMs = activePomodoro
    ? activePomodoro.history
        .filter(
          (s) => s.kind === 'focus' && toLocalDateKey(s.endedAt) === todayKey
        )
        .reduce((sum, s) => sum + s.durationMs, 0)
    : 0;
  const pomoLiveTodayMs =
    pomoTodayCompletedMs +
    (!pomoIsBreak && pomoMetrics ? pomoMetrics.currentElapsedMs : 0);

  const pomoStatusLabel = activePomodoro
    ? pomoIsBreak
      ? pomoIsRunning
        ? 'Перерыв'
        : 'Пауза (отдых)'
      : pomoIsRunning
        ? 'В работе'
        : !pomoIsBreak &&
            activePomodoro.status === 'paused' &&
            activePomodoro.waitingForFocus
          ? 'Ждёт фокус'
          : activePomodoro.status === 'paused'
            ? 'Пауза'
            : 'Готов'
    : '';

  // Activity computed metrics
  const actColor = activeActivity?.accentColor || '#f87171';
  const actHasRules = activeActivity
    ? activeActivity.trackedApps.length > 0 ||
      activeActivity.trackedRules.length > 0
    : false;
  const actMatchedNow = activeActivity
    ? isActivityMatched(activeActivity)
    : false;
  const actTodayMs = activeActivity
    ? activeActivity.dailyMs[todayKey] ?? 0
    : 0;
  const actMonthPrefix = todayKey.slice(0, 7);
  const actMonthMs = activeActivity
    ? Object.entries(activeActivity.dailyMs).reduce(
        (sum, [k, ms]) => (k.startsWith(actMonthPrefix) ? sum + ms : sum),
        0
      )
    : 0;
  const actClockStr = formatTimerClock(actTodayMs);
  const actStatusLabel = activeActivity
    ? !activeActivity.trackingEnabled
      ? 'На паузе'
      : !actHasRules
        ? 'Нет правил'
        : actMatchedNow
          ? 'Идёт сейчас'
          : 'Ожидание'
    : '';

  // Timer computed metrics
  const timerMetrics = activeTimer ? getTimerMetrics(activeTimer, now) : null;
  const timerColor = activeTimer?.accentColor || '#38bdf8';
  const timerIsRunning = timerMetrics?.isRunning ?? false;
  const timerIsCountdown = timerMetrics?.isCountdown ?? false;
  const timerIsAlarming = timerMetrics?.isAlarming ?? false;
  const timerClockStr = timerMetrics?.clockStr ?? '00:00';
  const timerStatusLabel = activeTimer
    ? timerIsAlarming
      ? 'Звучит сигнал!'
      : timerIsRunning
        ? timerIsCountdown
          ? 'Отсчёт'
          : 'Идёт'
        : activeTimer.status === 'paused'
          ? 'Пауза'
          : timerIsCountdown
            ? 'Таймер'
            : 'Секундомер'
    : '';

  const renderSoundBars = (color: string) => (
    <span className="island-sound-bars" style={{ color }} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </span>
  );

  const quickColor = '#f59e0b';
  const quickIsRunning = quickTimer?.status === 'running';
  const quickIsAlarming = quickTimer?.status === 'alarming';
  const quickElapsedMs = quickTimer
    ? quickTimer.accumulatedMs +
      (quickIsRunning && quickTimer.runStartedAt
        ? Math.max(0, now - quickTimer.runStartedAt)
        : 0)
    : 0;
  const quickTargetMs = quickTimer ? Math.max(60_000, quickTimer.targetMs) : 0;
  const quickRemainingMs = quickTimer
    ? Math.max(0, quickTargetMs - quickElapsedMs)
    : 0;
  const quickDisplayMs = quickIsAlarming
    ? 0
    : Math.ceil(quickRemainingMs / 1000) * 1000;
  const quickClockStr = quickTimer ? formatTimerClock(quickDisplayMs) : '00:00';
  const quickProgressPct = quickTimer
    ? quickIsAlarming
      ? 100
      : Math.min(100, Math.round((quickElapsedMs / quickTargetMs) * 100))
    : 0;

  const startQuickTimerMinutes = (minutes: number) => {
    const ts = Date.now();
    setNow(ts);
    const clamped = Math.max(1, Math.min(120, Math.round(minutes)));
    onChangeQuickTimer?.({
      targetMs: clamped * 60_000,
      accumulatedMs: 0,
      runStartedAt: ts,
      status: 'running',
    });
  };

  const toggleQuickTimer = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!quickTimer) return;
    const ts = Date.now();
    setNow(ts);
    if (quickIsAlarming) {
      onChangeQuickTimer?.(null);
    } else if (quickIsRunning) {
      onChangeQuickTimer?.({
        ...quickTimer,
        accumulatedMs: quickElapsedMs,
        runStartedAt: undefined,
        status: 'paused',
      });
    } else {
      onChangeQuickTimer?.({
        ...quickTimer,
        runStartedAt: ts,
        status: 'running',
      });
    }
  };

  const adjustQuickTimerMinutes = (deltaMin: number) => {
    if (!quickTimer || quickIsAlarming) {
      setCustomQuickMin((prev) =>
        Math.max(1, Math.min(120, prev + deltaMin))
      );
      return;
    }
    const minTarget = Math.max(
      60_000,
      Math.ceil((quickElapsedMs + 5_000) / 60_000) * 60_000
    );
    const nextTarget = Math.max(
      minTarget,
      Math.min(120 * 60_000, quickTimer.targetMs + deltaMin * 60_000)
    );
    onChangeQuickTimer?.({
      ...quickTimer,
      targetMs: nextTarget,
    });
  };

  const handleQuickWheel = (e: React.WheelEvent) => {
    e.stopPropagation();
    if (Math.abs(e.deltaY) < 1) return;
    const step = e.shiftKey ? 5 : 1;
    adjustQuickTimerMinutes(e.deltaY < 0 ? step : -step);
  };

  const pillIsActive =
    pomoIsRunning ||
    actMatchedNow ||
    timerIsRunning ||
    quickIsRunning ||
    Boolean(activeReminder?.enabled && !activeReminder?.isPausedByIdle);

  const remMetrics = activeReminder ? getReminderMetrics(activeReminder) : null;
  const remColor = activeReminder?.accentColor || '#22d3ee';
  const remIsAlarming = remMetrics?.isAlarming ?? false;
  const remIsIdlePaused = remMetrics?.isIdlePaused ?? false;
  const remClockStr = remMetrics?.clockStr ?? '00:00';
  const remStatusLabel = activeReminder
    ? remIsAlarming
      ? 'Пора!'
      : !activeReminder.enabled
        ? 'Пауза'
        : remIsIdlePaused
          ? 'Отошёл'
          : 'Активен'
    : '';

  const singleAlarmColor = !isCombo
    ? timerIsAlarming
      ? timerColor
      : remIsAlarming
        ? remColor
        : quickIsAlarming
          ? quickColor
          : undefined
    : undefined;

  const comboLabelParts: string[] = [];
  if (activePomodoro) comboLabelParts.push('Фокус');
  if (activeActivity) comboLabelParts.push('Активность');
  if (activeTimer) comboLabelParts.push('Таймер');
  if (activeReminder) comboLabelParts.push('Напоминание');
  if (activeCounter) comboLabelParts.push('Счётчик');
  if (quickTimer) comboLabelParts.push('Быстрый таймер');
  const comboLabel = comboLabelParts.join(' + ');

  const triggerCounterAdd = (counter: CounterNode, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const ts = Date.now();
    const keyToday = toLocalDateKey(ts);
    const curVal = counter.dailyCounts[keyToday] ?? 0;
    const step = Math.max(1, counter.step || 1);
    onUpdateCounter(counter.id, {
      dailyCounts: {
        ...counter.dailyCounts,
        [keyToday]: curVal + step,
      },
      ...(counter.reminderEnabled
        ? {
            reminderAccumulatedMs: 0,
            reminderAlarming: false,
            reminderPausedByIdle: false,
          }
        : {}),
    });
    const label = `+${step}${counter.unit ? ` ${counter.unit}` : ''}`;
    const color = counter.accentColor || '#38bdf8';
    const popupKey = ++popupSeqRef.current;
    setCounterPopups((prev) => [...prev.slice(-3), { key: popupKey, label, color }]);
    window.setTimeout(() => {
      setCounterPopups((prev) => prev.filter((p) => p.key !== popupKey));
    }, 780);
  };

  const renderCounterPillEmoji = (counter: CounterNode, size = 16) => {
    const val = counter.dailyCounts[todayKey] ?? 0;
    const unitSuffix = counter.unit ? ` ${counter.unit}` : '';
    const goalStr = counter.dailyGoal ? ` / ${counter.dailyGoal}${unitSuffix}` : '';
    const step = Math.max(1, counter.step || 1);
    const isAlarming = Boolean(counter.reminderAlarming);
    const color = counter.accentColor || '#38bdf8';
    return (
      <button
        type="button"
        className={`island-counter-emoji-btn ${
          counterPopups.length > 0 ? 'is-bumping' : ''
        } ${isAlarming ? 'is-alarming' : ''}`}
        style={
          isAlarming
            ? ({ '--timer-accent': color } as React.CSSProperties)
            : undefined
        }
        onClick={(e) => triggerCounterAdd(counter, e)}
        title={`${counter.title}: ${val}${unitSuffix}${goalStr} (нажмите для +${step}${unitSuffix})`}
      >
        <span
          className={`island-counter-emoji-glyph ${
            isAlarming ? 'island-ringing-icon' : ''
          }`}
          style={{ fontSize: size }}
        >
          {counter.icon || <Droplets size={size} />}
        </span>
        {counterPopups.map((p) => (
          <span
            key={p.key}
            className="island-counter-float"
            style={{ color: p.color }}
          >
            {p.label}
          </span>
        ))}
      </button>
    );
  };

  if (!expanded) {
    const toggleTimerAction = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!activeTimer) return;
      const ts = Date.now();
      setNow(ts);
      if (timerIsAlarming) {
        onUpdateTimer(activeTimer.id, createTimerDismissAlarmPatch());
      } else if (timerIsRunning) {
        onUpdateTimer(activeTimer.id, createTimerPausePatch(activeTimer, ts));
      } else {
        onUpdateTimer(activeTimer.id, createTimerStartPatch(ts));
      }
    };

    const togglePomoAction = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!activePomodoro) return;
      const ts = Date.now();
      setNow(ts);
      if (pomoIsRunning) {
        onUpdatePomodoro(activePomodoro.id, createPausePatch(activePomodoro, ts));
      } else {
        onUpdatePomodoro(activePomodoro.id, createStartPatch(ts));
      }
    };

    const toggleReminderAction = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!activeReminder) return;
      if (remIsAlarming) {
        onUpdateReminder(
          activeReminder.id,
          createReminderConfirmPatch(activeReminder)
        );
      } else {
        onUpdateReminder(activeReminder.id, { enabled: !activeReminder.enabled });
      }
    };

    const renderComboHorizontalSegments = () => {
      const segments: React.ReactNode[] = [];
      if (activePomodoro) {
        segments.push(
          <div
            key="pomo"
            className="island-combo-pill-half"
            title={`${activePomodoro.title} — ${pomoStatusLabel}`}
          >
            <span
              className={`island-live-dot ${pomoIsRunning ? 'pulsing' : ''}`}
              style={{ backgroundColor: pomoActiveColor }}
            />
            <span className="island-emoji">
              {activePomodoro.icon || <Timer size={14} />}
            </span>
            <span className="island-pill-clock" style={{ color: pomoActiveColor }}>
              {pomoClockStr}
            </span>
            <button
              type="button"
              className="island-pill-action"
              onClick={togglePomoAction}
              title={pomoIsRunning ? 'Пауза фокуса' : 'Начать фокус'}
            >
              {pomoIsRunning ? <Pause size={11} /> : <Play size={11} />}
            </button>
          </div>
        );
      }

      if (activeActivity) {
        if (segments.length > 0) {
          segments.push(<span key="div-act" className="island-combo-v-divider" />);
        }
        segments.push(
          <div
            key="act"
            className="island-combo-pill-half"
            title={`${activeActivity.title} — ${actStatusLabel}`}
          >
            <span
              className={`island-live-dot ${actMatchedNow ? 'pulsing' : ''}`}
              style={{
                backgroundColor: activeActivity.trackingEnabled
                  ? actColor
                  : 'rgba(255,255,255,0.28)',
              }}
            />
            <span className="island-emoji">
              {activeActivity.icon || <Activity size={14} />}
            </span>
            <span className="island-pill-clock" style={{ color: actColor }}>
              {actClockStr}
            </span>
          </div>
        );
      }

      if (activeTimer) {
        if (segments.length > 0) {
          segments.push(<span key="div-timer" className="island-combo-v-divider" />);
        }
        segments.push(
          <div
            key="timer"
            className={`island-combo-pill-half ${timerIsAlarming ? 'is-alarming' : ''}`}
            style={{ '--timer-accent': timerColor } as React.CSSProperties}
            title={`${activeTimer.title} — ${timerStatusLabel}`}
          >
            {timerIsAlarming ? (
              renderSoundBars(timerColor)
            ) : (
              <span
                className={`island-live-dot ${timerIsRunning ? 'pulsing' : ''}`}
                style={{ backgroundColor: timerColor }}
              />
            )}
            <span className={`island-emoji ${timerIsAlarming ? 'island-ringing-icon' : ''}`}>
              {timerIsAlarming ? (
                <Volume2 size={14} style={{ color: timerColor }} />
              ) : (
                activeTimer.icon ||
                (timerIsCountdown ? <Hourglass size={14} /> : <Timer size={14} />)
              )}
            </span>
            <span className="island-pill-clock" style={{ color: timerColor }}>
              {timerClockStr}
            </span>
            <button
              type="button"
              className="island-pill-action"
              onClick={toggleTimerAction}
              title={
                timerIsAlarming
                  ? 'Выключить сигнал'
                  : timerIsRunning
                    ? 'Пауза таймера'
                    : 'Запустить таймер'
              }
            >
              {timerIsAlarming ? (
                <Check size={11} />
              ) : timerIsRunning ? (
                <Pause size={11} />
              ) : (
                <Play size={11} />
              )}
            </button>
          </div>
        );
      }

      if (activeReminder) {
        if (segments.length > 0) {
          segments.push(<span key="div-rem" className="island-combo-v-divider" />);
        }
        segments.push(
          <div
            key="reminder"
            className={`island-combo-pill-half ${remIsAlarming ? 'is-alarming' : ''}`}
            style={{ '--timer-accent': remColor } as React.CSSProperties}
            title={`${activeReminder.title} — ${remStatusLabel}`}
          >
            {remIsAlarming ? (
              renderSoundBars(remColor)
            ) : (
              <span
                className={`island-live-dot ${
                  activeReminder.enabled && !remIsIdlePaused ? 'pulsing' : ''
                }`}
                style={{
                  backgroundColor:
                    activeReminder.enabled && !remIsIdlePaused
                      ? remColor
                      : 'rgba(255,255,255,0.28)',
                }}
              />
            )}
            <span className={`island-emoji ${remIsAlarming ? 'island-ringing-icon' : ''}`}>
              {remIsAlarming ? (
                <Volume2 size={14} style={{ color: remColor }} />
              ) : (
                activeReminder.icon || <BellRing size={14} />
              )}
            </span>
            <span className="island-pill-clock" style={{ color: remColor }}>
              {remClockStr}
            </span>
            <button
              type="button"
              className="island-pill-action"
              onClick={toggleReminderAction}
              title={
                remIsAlarming
                  ? 'Сделано'
                  : activeReminder.enabled
                    ? 'Пауза'
                    : 'Включить'
              }
            >
              {remIsAlarming ? (
                <Check size={11} />
              ) : activeReminder.enabled ? (
                <Pause size={11} />
              ) : (
                <Play size={11} />
              )}
            </button>
          </div>
        );
      }

      if (activeCounter) {
        if (segments.length > 0) {
          segments.push(
            <span key="div-counter" className="island-combo-v-divider" />
          );
        }
        segments.push(
          <div key="counter" className="island-combo-pill-half">
            {renderCounterPillEmoji(activeCounter, 16)}
          </div>
        );
      }

      if (quickTimer) {
        if (segments.length > 0) {
          segments.push(
            <span key="div-quick" className="island-combo-v-divider" />
          );
        }
        segments.push(
          <div
            key="quick-timer"
            className={`island-combo-pill-half ${quickIsAlarming ? 'is-alarming' : ''}`}
            style={
              quickIsAlarming
                ? ({ '--timer-accent': quickColor } as React.CSSProperties)
                : undefined
            }
            onWheel={handleQuickWheel}
            title="Быстрый таймер · колёсико мыши: ±1 мин"
          >
            <span
              className={`island-live-dot ${quickIsRunning ? 'pulsing' : ''}`}
              style={{ backgroundColor: quickColor }}
            />
            {quickIsAlarming ? (
              <BellRing
                size={13}
                className="island-ringing-icon"
                style={{ color: quickColor, flexShrink: 0 }}
              />
            ) : (
              <Zap size={12} style={{ color: quickColor, flexShrink: 0 }} />
            )}
            <span className="island-pill-clock" style={{ color: quickColor }}>
              {quickIsAlarming ? 'Время!' : quickClockStr}
            </span>
            <button
              type="button"
              className="island-pill-action"
              onClick={toggleQuickTimer}
              title={
                quickIsAlarming
                  ? 'ОК'
                  : quickIsRunning
                    ? 'Пауза'
                    : 'Старт'
              }
            >
              {quickIsAlarming ? (
                <Check size={11} />
              ) : quickIsRunning ? (
                <Pause size={10} />
              ) : (
                <Play size={10} />
              )}
            </button>
          </div>
        );
      }

      if (appLimitAlert) {
        if (segments.length > 0) {
          segments.push(
            <span key="div-limit" className="island-combo-v-divider" />
          );
        }
        segments.push(
          <div
            key="limit-alert"
            className="island-combo-pill-half is-alarming"
            style={{ '--timer-accent': '#f87171' } as React.CSSProperties}
            title={`Лимит ${appLimitAlert.label}: ${appLimitAlert.limitMinutes} мин`}
          >
            <ShieldAlert size={13} style={{ color: '#f87171', flexShrink: 0 }} />
            <span className="island-pill-clock" style={{ color: '#f87171' }}>
              {appLimitAlert.label}
            </span>
            {appLimitAlert.dismissible !== false && onDismissAppLimitAlert && (
              <button
                type="button"
                className="island-pill-action"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismissAppLimitAlert();
                }}
                title="Понятно (отложить на 1 мин)"
              >
                <Check size={11} />
              </button>
            )}
          </div>
        );
      }

      return segments;
    };

    const renderComboVerticalBlocks = () => {
      const blocks: React.ReactNode[] = [];
      if (activePomodoro) {
        blocks.push(
          <div
            key="pomo-v"
            className="island-combo-v-block"
            title={`${activePomodoro.title}: ${pomoStatusLabel}`}
          >
            <span
              className={`island-live-dot ${pomoIsRunning ? 'pulsing' : ''}`}
              style={{ backgroundColor: pomoActiveColor }}
            />
            <span className="island-emoji">
              {activePomodoro.icon || <Timer size={13} />}
            </span>
            <span className="island-pill-clock" style={{ color: pomoActiveColor }}>
              {pomoClockStr}
            </span>
          </div>
        );
      }

      if (activeActivity) {
        if (blocks.length > 0) {
          blocks.push(<span key="hdiv-act" className="island-combo-h-divider" />);
        }
        blocks.push(
          <div
            key="act-v"
            className="island-combo-v-block"
            title={`${activeActivity.title}: ${actStatusLabel}`}
          >
            <span
              className={`island-live-dot ${actMatchedNow ? 'pulsing' : ''}`}
              style={{
                backgroundColor: activeActivity.trackingEnabled
                  ? actColor
                  : 'rgba(255,255,255,0.28)',
              }}
            />
            <span className="island-emoji">
              {activeActivity.icon || <Activity size={13} />}
            </span>
            <span className="island-pill-clock" style={{ color: actColor }}>
              {actClockStr}
            </span>
          </div>
        );
      }

      if (activeTimer) {
        if (blocks.length > 0) {
          blocks.push(<span key="hdiv-timer" className="island-combo-h-divider" />);
        }
        blocks.push(
          <div
            key="timer-v"
            className={`island-combo-v-block ${timerIsAlarming ? 'is-alarming' : ''}`}
            style={{ '--timer-accent': timerColor } as React.CSSProperties}
            title={`${activeTimer.title}: ${timerStatusLabel}`}
          >
            {timerIsAlarming ? (
              renderSoundBars(timerColor)
            ) : (
              <span
                className={`island-live-dot ${timerIsRunning ? 'pulsing' : ''}`}
                style={{ backgroundColor: timerColor }}
              />
            )}
            <span className={`island-emoji ${timerIsAlarming ? 'island-ringing-icon' : ''}`}>
              {timerIsAlarming ? (
                <Volume2 size={13} style={{ color: timerColor }} />
              ) : (
                activeTimer.icon ||
                (timerIsCountdown ? <Hourglass size={13} /> : <Timer size={13} />)
              )}
            </span>
            <span className="island-pill-clock" style={{ color: timerColor }}>
              {timerClockStr}
            </span>
          </div>
        );
      }

      if (activeReminder) {
        if (blocks.length > 0) {
          blocks.push(<span key="hdiv-rem" className="island-combo-h-divider" />);
        }
        blocks.push(
          <div
            key="rem-v"
            className={`island-combo-v-block ${remIsAlarming ? 'is-alarming' : ''}`}
            style={{ '--timer-accent': remColor } as React.CSSProperties}
            title={`${activeReminder.title}: ${remStatusLabel}`}
          >
            {remIsAlarming ? (
              renderSoundBars(remColor)
            ) : (
              <span
                className={`island-live-dot ${
                  activeReminder.enabled && !remIsIdlePaused ? 'pulsing' : ''
                }`}
                style={{
                  backgroundColor:
                    activeReminder.enabled && !remIsIdlePaused
                      ? remColor
                      : 'rgba(255,255,255,0.28)',
                }}
              />
            )}
            <span className={`island-emoji ${remIsAlarming ? 'island-ringing-icon' : ''}`}>
              {remIsAlarming ? (
                <Volume2 size={13} style={{ color: remColor }} />
              ) : (
                activeReminder.icon || <BellRing size={13} />
              )}
            </span>
            <span className="island-pill-clock" style={{ color: remColor }}>
              {remClockStr}
            </span>
          </div>
        );
      }

      if (activePomodoro) {
        blocks.push(
          <button
            key="pomo-btn"
            type="button"
            className="island-pill-action"
            onClick={togglePomoAction}
            title={pomoIsRunning ? 'Пауза фокуса' : 'Начать фокус'}
          >
            {pomoIsRunning ? <Pause size={12} /> : <Play size={12} />}
          </button>
        );
      } else if (activeTimer) {
        blocks.push(
          <button
            key="timer-btn"
            type="button"
            className="island-pill-action"
            onClick={toggleTimerAction}
            title={
              timerIsAlarming
                ? 'Выключить сигнал'
                : timerIsRunning
                  ? 'Пауза'
                  : 'Старт'
            }
          >
            {timerIsAlarming ? (
              <Check size={12} />
            ) : timerIsRunning ? (
              <Pause size={12} />
            ) : (
              <Play size={12} />
            )}
          </button>
        );
      } else if (activeReminder) {
        blocks.push(
          <button
            key="rem-btn"
            type="button"
            className="island-pill-action"
            onClick={toggleReminderAction}
            title={
              remIsAlarming
                ? 'Сделано'
                : activeReminder.enabled
                  ? 'Пауза'
                  : 'Включить'
            }
          >
            {remIsAlarming ? (
              <Check size={12} />
            ) : activeReminder.enabled ? (
              <Pause size={12} />
            ) : (
              <Play size={12} />
            )}
          </button>
        );
      }

      if (activeCounter) {
        if (blocks.length > 0) {
          blocks.push(
            <span key="hdiv-counter" className="island-combo-h-divider" />
          );
        }
        blocks.push(
          <div key="counter-v" className="island-combo-v-block">
            {renderCounterPillEmoji(activeCounter, 17)}
          </div>
        );
      }

      if (quickTimer) {
        if (blocks.length > 0) {
          blocks.push(
            <span key="hdiv-quick" className="island-combo-h-divider" />
          );
        }
        blocks.push(
          <div
            key="quick-v"
            className={`island-combo-v-block ${quickIsAlarming ? 'is-alarming' : ''}`}
            style={
              quickIsAlarming
                ? ({ '--timer-accent': quickColor } as React.CSSProperties)
                : undefined
            }
            onWheel={handleQuickWheel}
            title="Быстрый таймер · колёсико: ±1 мин"
          >
            <span
              className={`island-live-dot ${quickIsRunning ? 'pulsing' : ''}`}
              style={{ backgroundColor: quickColor }}
            />
            <span className="island-pill-clock" style={{ color: quickColor }}>
              {quickIsAlarming ? '!' : quickClockStr}
            </span>
            <button
              type="button"
              className="island-pill-action"
              onClick={toggleQuickTimer}
              title={
                quickIsAlarming
                  ? 'ОК'
                  : quickIsRunning
                    ? 'Пауза'
                    : 'Старт'
              }
            >
              {quickIsAlarming ? (
                <Check size={10} />
              ) : quickIsRunning ? (
                <Pause size={10} />
              ) : (
                <Play size={10} />
              )}
            </button>
          </div>
        );
      }

      if (appLimitAlert) {
        if (blocks.length > 0) {
          blocks.push(
            <span key="hdiv-limit" className="island-combo-h-divider" />
          );
        }
        blocks.push(
          <div
            key="limit-v"
            className="island-combo-v-block is-alarming"
            style={{ '--timer-accent': '#f87171' } as React.CSSProperties}
            title={`Лимит ${appLimitAlert.label}: ${appLimitAlert.limitMinutes} мин`}
          >
            <ShieldAlert
              size={13}
              className={appLimitAlert.dismissible === false ? 'island-ringing-icon' : ''}
              style={{ color: '#f87171' }}
            />
            <span className="island-pill-clock" style={{ color: '#f87171' }}>
              {appLimitAlert.limitMinutes}м
            </span>
          </div>
        );
      }

      return blocks;
    };

    const pillHasLimitAlert = Boolean(appLimitAlert);
    const effectivePillCombo = isCombo || (items.length > 0 && pillHasLimitAlert);
    const pillAlarmColor =
      appLimitAlert && appLimitAlert.dismissible === false
        ? '#f87171'
        : singleAlarmColor;

    const getCounterProgress = (): { pct: number; color: string } | null => {
      if (!activeCounter) return null;
      const color = activeCounter.accentColor || '#38bdf8';
      if (activeCounter.dailyGoal && activeCounter.dailyGoal > 0) {
        const val = activeCounter.dailyCounts[todayKey] ?? 0;
        return {
          pct: Math.min(100, Math.round((val / activeCounter.dailyGoal) * 100)),
          color,
        };
      }
      if (activeCounter.reminderEnabled) {
        const intervalMs =
          Math.max(1, activeCounter.reminderIntervalMinutes || 45) * 60_000;
        const accMs = Math.max(0, activeCounter.reminderAccumulatedMs || 0);
        return {
          pct: activeCounter.reminderAlarming
            ? 100
            : Math.min(100, Math.round((accMs / intervalMs) * 100)),
          color,
        };
      }
      return null;
    };

    const pillProgress: { pct: number; color: string } | null = appLimitAlert
      ? {
          pct: Math.min(
            100,
            Math.round(
              (appLimitAlert.usedMs /
                Math.max(1, appLimitAlert.limitMinutes * 60_000)) *
                100
            )
          ),
          color: '#f87171',
        }
      : activeTimer && (timerIsAlarming || (timerIsCountdown && timerIsRunning))
        ? {
            pct: timerIsAlarming ? 100 : (timerMetrics?.progressPct ?? 0),
            color: timerColor,
          }
        : quickTimer && (quickIsAlarming || quickIsRunning)
          ? { pct: quickProgressPct, color: quickColor }
          : activePomodoro && pomoIsRunning
            ? { pct: pomoProgressPct, color: pomoActiveColor }
            : activeReminder && (remIsAlarming || activeReminder.enabled)
              ? {
                  pct: remIsAlarming ? 100 : (remMetrics?.progressPct ?? 0),
                  color: remColor,
                }
              : quickTimer
                ? { pct: quickProgressPct, color: quickColor }
                : activePomodoro
                  ? { pct: pomoProgressPct, color: pomoActiveColor }
                  : activeTimer && timerIsCountdown
                    ? { pct: timerMetrics?.progressPct ?? 0, color: timerColor }
                    : activeReminder
                      ? { pct: remMetrics?.progressPct ?? 0, color: remColor }
                      : getCounterProgress();

    return (
      <div
        className={`dynamic-island-pill ${pillIsActive ? 'is-running' : ''} ${
          pomoIsBreak ? 'is-break' : ''
        } ${isVertical ? 'is-vertical' : ''} ${effectivePillCombo ? 'is-combo' : ''} ${
          pillAlarmColor ? 'is-alarming' : ''
        }`}
        style={
          pillAlarmColor
            ? ({ '--timer-accent': pillAlarmColor } as React.CSSProperties)
            : undefined
        }
        onPointerDown={onPointerDown}
        onClick={() => {
          if (suppressClickRef.current) return;
          onExpand();
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onExpand();
          }
        }}
        title="Перетащите или нажмите, чтобы раскрыть Dynamic Island"
      >
        {pillProgress && (
          <span className="island-pill-progress-track" aria-hidden="true">
            <span
              className="island-pill-progress-fill"
              style={
                isVertical
                  ? {
                      height: `${pillProgress.pct}%`,
                      color: pillProgress.color,
                      backgroundColor: pillProgress.color,
                    }
                  : {
                      width: `${pillProgress.pct}%`,
                      color: pillProgress.color,
                      backgroundColor: pillProgress.color,
                    }
              }
            />
          </span>
        )}
        {onOpenAi && (
          <button
            type="button"
            className="island-pill-ai-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenAi();
            }}
            title="Открыть ИИ-чат Ollama (Shift+Alt+A)"
          >
            <Sparkles size={12} />
          </button>
        )}
        {isCombo ? (
          isVertical ? (
            renderComboVerticalBlocks()
          ) : (
            renderComboHorizontalSegments()
          )
        ) : activePomodoro ? (
          <>
            <span
              className={`island-live-dot ${pomoIsRunning ? 'pulsing' : ''}`}
              style={{ backgroundColor: pomoActiveColor }}
            />
            <span className="island-emoji">
              {activePomodoro.icon || <Timer size={14} />}
            </span>
            {!isVertical && (
              <span className="island-pill-title">{activePomodoro.title}</span>
            )}
            <span
              className="island-pill-clock"
              style={{ color: pomoActiveColor }}
            >
              {pomoClockStr}
            </span>
            {pomodoros.length > 1 && (
              <span className="island-more-badge">+{pomodoros.length - 1}</span>
            )}
            <button
              type="button"
              className="island-pill-action"
              onClick={(e) => {
                e.stopPropagation();
                const ts = Date.now();
                setNow(ts);
                if (pomoIsRunning) {
                  onUpdatePomodoro(
                    activePomodoro.id,
                    createPausePatch(activePomodoro, ts)
                  );
                } else {
                  onUpdatePomodoro(activePomodoro.id, createStartPatch(ts));
                }
              }}
              title={pomoIsRunning ? 'Пауза' : 'Начать'}
            >
              {pomoIsRunning ? <Pause size={12} /> : <Play size={12} />}
            </button>
          </>
        ) : activeActivity ? (
          <>
            <span
              className={`island-live-dot ${actMatchedNow ? 'pulsing' : ''}`}
              style={{
                backgroundColor: activeActivity.trackingEnabled
                  ? actColor
                  : 'rgba(255,255,255,0.28)',
              }}
            />
            <span className="island-emoji">
              {activeActivity.icon || <Activity size={14} />}
            </span>
            {!isVertical && (
              <span className="island-pill-title">{activeActivity.title}</span>
            )}
            <span className="island-pill-clock" style={{ color: actColor }}>
              {actClockStr}
            </span>
            {activities.length > 1 && (
              <span className="island-more-badge">
                +{activities.length - 1}
              </span>
            )}
            <button
              type="button"
              className="island-pill-action"
              onClick={(e) => {
                e.stopPropagation();
                onUpdateActivity(activeActivity.id, {
                  trackingEnabled: !activeActivity.trackingEnabled,
                });
              }}
              title={
                activeActivity.trackingEnabled
                  ? 'Поставить трекинг на паузу'
                  : 'Включить трекинг'
              }
            >
              {activeActivity.trackingEnabled ? (
                <Pause size={12} />
              ) : (
                <Play size={12} />
              )}
            </button>
          </>
        ) : activeTimer ? (
          <>
            {timerIsAlarming ? (
              renderSoundBars(timerColor)
            ) : (
              <span
                className={`island-live-dot ${timerIsRunning ? 'pulsing' : ''}`}
                style={{ backgroundColor: timerColor }}
              />
            )}
            <span
              className={`island-emoji ${timerIsAlarming ? 'island-ringing-icon' : ''}`}
            >
              {timerIsAlarming ? (
                <Volume2 size={14} style={{ color: timerColor }} />
              ) : (
                activeTimer.icon ||
                (timerIsCountdown ? <Hourglass size={14} /> : <Timer size={14} />)
              )}
            </span>
            {!isVertical && (
              <span className="island-pill-title">{activeTimer.title}</span>
            )}
            <span className="island-pill-clock" style={{ color: timerColor }}>
              {timerClockStr}
            </span>
            {timers.length > 1 && (
              <span className="island-more-badge">+{timers.length - 1}</span>
            )}
            <button
              type="button"
              className="island-pill-action"
              onClick={toggleTimerAction}
              title={
                timerIsAlarming
                  ? 'Выключить сигнал'
                  : timerIsRunning
                    ? 'Пауза'
                    : 'Старт'
              }
            >
              {timerIsAlarming ? (
                <Check size={12} />
              ) : timerIsRunning ? (
                <Pause size={12} />
              ) : (
                <Play size={12} />
              )}
            </button>
          </>
        ) : activeReminder ? (
          <>
            {remIsAlarming ? (
              renderSoundBars(remColor)
            ) : (
              <span
                className={`island-live-dot ${
                  activeReminder.enabled && !remIsIdlePaused ? 'pulsing' : ''
                }`}
                style={{
                  backgroundColor:
                    activeReminder.enabled && !remIsIdlePaused
                      ? remColor
                      : 'rgba(255,255,255,0.28)',
                }}
              />
            )}
            <span
              className={`island-emoji ${remIsAlarming ? 'island-ringing-icon' : ''}`}
            >
              {remIsAlarming ? (
                <Volume2 size={14} style={{ color: remColor }} />
              ) : (
                activeReminder.icon || <BellRing size={14} />
              )}
            </span>
            {!isVertical && (
              <span className="island-pill-title">{activeReminder.title}</span>
            )}
            <span className="island-pill-clock" style={{ color: remColor }}>
              {remClockStr}
            </span>
            {reminders.length > 1 && (
              <span className="island-more-badge">+{reminders.length - 1}</span>
            )}
            <button
              type="button"
              className="island-pill-action"
              onClick={toggleReminderAction}
              title={
                remIsAlarming
                  ? 'Сделано'
                  : activeReminder.enabled
                    ? 'Пауза'
                    : 'Включить'
              }
            >
              {remIsAlarming ? (
                <Check size={12} />
              ) : activeReminder.enabled ? (
                <Pause size={12} />
              ) : (
                <Play size={12} />
              )}
            </button>
          </>
        ) : activeCounter ? (
          <>
            {renderCounterPillEmoji(activeCounter, 18)}
            {counters.length > 1 && (
              <span className="island-more-badge">+{counters.length - 1}</span>
            )}
          </>
        ) : quickTimer ? (
          <div
            className="island-combo-pill-half"
            style={{ width: '100%', justifyContent: 'space-between' }}
            onWheel={handleQuickWheel}
            title="Быстрый таймер · колёсико мыши: ±1 мин"
          >
            {quickIsAlarming ? (
              renderSoundBars(quickColor)
            ) : (
              <span
                className={`island-live-dot ${quickIsRunning ? 'pulsing' : ''}`}
                style={{ backgroundColor: quickColor }}
              />
            )}
            <span
              className={`island-emoji ${quickIsAlarming ? 'island-ringing-icon' : ''}`}
            >
              {quickIsAlarming ? (
                <Volume2 size={14} style={{ color: quickColor }} />
              ) : (
                <Zap size={13} style={{ color: quickColor }} />
              )}
            </span>
            {!isVertical && (
              <span className="island-pill-title">Быстрый</span>
            )}
            <span className="island-pill-clock" style={{ color: quickColor }}>
              {quickClockStr}
            </span>
            <button
              type="button"
              className="island-pill-action"
              onClick={toggleQuickTimer}
              title={
                quickIsAlarming
                  ? 'ОК'
                  : quickIsRunning
                    ? 'Пауза'
                    : 'Старт'
              }
            >
              {quickIsAlarming ? (
                <Check size={12} />
              ) : quickIsRunning ? (
                <Pause size={12} />
              ) : (
                <Play size={12} />
              )}
            </button>
          </div>
        ) : appLimitAlert ? (
          <>
            <ShieldAlert
              size={14}
              className={appLimitAlert.dismissible === false ? 'island-ringing-icon' : ''}
              style={{ color: '#f87171', flexShrink: 0 }}
            />
            <span className="island-pill-title">
              {appLimitAlert.dismissible === false ? 'Закройте:' : 'Лимит:'}{' '}
              {appLimitAlert.label}
            </span>
            <span className="island-pill-clock" style={{ color: '#f87171' }}>
              {appLimitAlert.limitMinutes}м
            </span>
            {appLimitAlert.dismissible !== false && onDismissAppLimitAlert && (
              <button
                type="button"
                className="island-pill-action"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismissAppLimitAlert();
                }}
                title="Понятно (отложить на 1 мин)"
              >
                <Check size={12} />
              </button>
            )}
          </>
        ) : null}

        {!isCombo && items.length > 0 && appLimitAlert && (
          isVertical ? (
            <>
              <span className="island-combo-h-divider" />
              <div
                className="island-combo-v-block is-alarming"
                style={{ '--timer-accent': '#f87171' } as React.CSSProperties}
                title={`Лимит ${appLimitAlert.label}: ${appLimitAlert.limitMinutes} мин`}
              >
                <ShieldAlert
                  size={13}
                  className={
                    appLimitAlert.dismissible === false ? 'island-ringing-icon' : ''
                  }
                  style={{ color: '#f87171' }}
                />
                <span className="island-pill-clock" style={{ color: '#f87171' }}>
                  {appLimitAlert.limitMinutes}м
                </span>
              </div>
            </>
          ) : (
            <>
              <span className="island-combo-v-divider" />
              <div
                className="island-combo-pill-half is-alarming"
                style={{ '--timer-accent': '#f87171' } as React.CSSProperties}
                title={`Лимит ${appLimitAlert.label}: ${appLimitAlert.limitMinutes} мин`}
              >
                <ShieldAlert
                  size={13}
                  className={
                    appLimitAlert.dismissible === false ? 'island-ringing-icon' : ''
                  }
                  style={{ color: '#f87171', flexShrink: 0 }}
                />
                <span className="island-pill-clock" style={{ color: '#f87171' }}>
                  {appLimitAlert.label}
                </span>
                {appLimitAlert.dismissible !== false && onDismissAppLimitAlert && (
                  <button
                    type="button"
                    className="island-pill-action"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDismissAppLimitAlert();
                    }}
                    title="Понятно (отложить на 1 мин)"
                  >
                    <Check size={11} />
                  </button>
                )}
              </div>
            </>
          )
        )}
      </div>
    );
  }

  const renderPomodoroSection = (pomodoro: PomodoroNode, compactHeader: boolean) => {
    const pathLabel = getPathLabel(pomodoro);
    return (
      <div className="island-section">
        {pomodoros.length > 1 && (
          <div className="island-switcher">
            {pomodoros.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`island-switch-btn ${
                  item.id === pomodoro.id ? 'active' : ''
                }`}
                onClick={() => setSelectedPomodoroId(item.id)}
              >
                <span>{item.icon || '🍅'}</span>
                <span>{item.title}</span>
              </button>
            ))}
          </div>
        )}

        <div
          className={`island-card-header ${
            !compactHeader ? 'island-drag-handle' : ''
          }`}
          onPointerDown={!compactHeader ? onPointerDown : undefined}
          title={!compactHeader ? 'Перетащить Dynamic Island' : undefined}
        >
          <div className="island-card-title-wrap">
            <span className="island-card-emoji">
              {pomodoro.icon || <Timer size={16} />}
            </span>
            <div className="island-card-titles">
              {pathLabel && <span className="island-card-path">{pathLabel}</span>}
              <strong className="island-card-title">{pomodoro.title}</strong>
            </div>
          </div>

          <div className="island-card-top-btns">
            {!compactHeader && hasSavedPos && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onResetPosition}
                title="Сбросить позицию по центру"
              >
                <LocateFixed size={13} />
              </button>
            )}
            <button
              type="button"
              className="island-icon-btn"
              onClick={() => {
                onOpenItem(pomodoro.id);
                onCollapse();
              }}
              title="Открыть статистику и настройки"
            >
              <ExternalLink size={13} />
            </button>
            <button
              type="button"
              className="island-icon-btn danger"
              onClick={() => onUnpinFromIsland(pomodoro.id)}
              title="Убрать из Dynamic Island"
            >
              <X size={13} />
            </button>
            {!compactHeader && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onCollapse}
                title="Свернуть"
              >
                <ChevronUp size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="island-card-metrics">
          <div className="island-card-clock-wrap">
            <span
              className="island-card-clock"
              style={{ color: pomoActiveColor }}
            >
              {pomoClockStr}
            </span>
            <span
              className="island-status-tag"
              style={{
                color: pomoActiveColor,
                borderColor: `${pomoActiveColor}44`,
                background: `${pomoActiveColor}18`,
              }}
            >
              {pomoStatusLabel}
            </span>
          </div>

          <div className="island-totals">
            <span>
              Сегодня:{' '}
              <strong>{formatTotalWorkCompact(pomoLiveTodayMs)}</strong>
            </span>
            <span>
              Всего:{' '}
              <strong>
                {formatTotalWorkCompact(pomoMetrics?.liveTotalFocusMs ?? 0)}
              </strong>
            </span>
          </div>
        </div>

        <div className="island-progress-bar">
          <div
            className="island-progress-fill"
            style={{
              width: `${pomoProgressPct}%`,
              backgroundColor: pomoActiveColor,
            }}
          />
        </div>

        <div className="island-controls">
          {pomoIsBreak ? (
            <>
              {pomoIsRunning ? (
                <button
                  type="button"
                  className="island-ctrl-btn"
                  onClick={() => {
                    const ts = Date.now();
                    setNow(ts);
                    onUpdatePomodoro(
                      pomodoro.id,
                      createPausePatch(pomodoro, ts)
                    );
                  }}
                >
                  <Pause size={13} />
                  <span>Пауза</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="island-ctrl-btn"
                  style={{
                    color: BREAK_ORANGE,
                    borderColor: 'rgba(251, 146, 60, 0.45)',
                  }}
                  onClick={() => {
                    const ts = Date.now();
                    setNow(ts);
                    onUpdatePomodoro(pomodoro.id, createStartPatch(ts));
                  }}
                >
                  <Play size={13} />
                  <span>Продолжить</span>
                </button>
              )}
              <button
                type="button"
                className="island-ctrl-btn"
                onClick={() => {
                  const ts = Date.now();
                  setNow(ts);
                  onUpdatePomodoro(pomodoro.id, createEndBreakPatch());
                }}
              >
                <Check size={13} />
                <span>К работе</span>
              </button>
            </>
          ) : (
            <>
              {pomoIsRunning ? (
                <button
                  type="button"
                  className="island-ctrl-btn"
                  onClick={() => {
                    const ts = Date.now();
                    setNow(ts);
                    onUpdatePomodoro(
                      pomodoro.id,
                      createPausePatch(pomodoro, ts)
                    );
                  }}
                >
                  <Pause size={13} />
                  <span>Пауза</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="island-ctrl-btn"
                  style={{
                    color: pomoFocusColor,
                    borderColor: `${pomoFocusColor}55`,
                  }}
                  onClick={() => {
                    const ts = Date.now();
                    setNow(ts);
                    onUpdatePomodoro(pomodoro.id, createStartPatch(ts));
                  }}
                >
                  <Play size={13} />
                  <span>
                    {pomodoro.status === 'paused' ? 'Далее' : 'Начать'}
                  </span>
                </button>
              )}

              {(pomoIsRunning || pomodoro.status === 'paused') && (
                <button
                  type="button"
                  className="island-ctrl-btn"
                  onClick={() => {
                    const ts = Date.now();
                    setNow(ts);
                    onUpdatePomodoro(
                      pomodoro.id,
                      createFinishFocusPatch(pomodoro, ts)
                    );
                  }}
                >
                  <Check size={13} />
                  <span>Завершить</span>
                </button>
              )}

              <button
                type="button"
                className="island-ctrl-btn break-btn"
                onClick={() => {
                  const ts = Date.now();
                  setNow(ts);
                  onUpdatePomodoro(
                    pomodoro.id,
                    createStartBreakPatch(pomodoro, ts)
                  );
                }}
              >
                <Coffee size={13} />
                <span>Отдых</span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderActivitySection = (
    activity: ActivityNode,
    compactHeader: boolean
  ) => {
    const pathLabel = getPathLabel(activity);
    return (
      <div className="island-section">
        {activities.length > 1 && (
          <div className="island-switcher">
            {activities.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`island-switch-btn ${
                  item.id === activity.id ? 'active' : ''
                }`}
                onClick={() => setSelectedActivityId(item.id)}
              >
                <span>{item.icon || '🕳️'}</span>
                <span>{item.title}</span>
              </button>
            ))}
          </div>
        )}

        <div
          className={`island-card-header ${
            !compactHeader ? 'island-drag-handle' : ''
          }`}
          onPointerDown={!compactHeader ? onPointerDown : undefined}
          title={!compactHeader ? 'Перетащить Dynamic Island' : undefined}
        >
          <div className="island-card-title-wrap">
            <span className="island-card-emoji">
              {activity.icon || <Activity size={16} />}
            </span>
            <div className="island-card-titles">
              {pathLabel && (
                <span
                  className="island-card-path"
                  style={{ color: actColor }}
                >
                  {pathLabel}
                </span>
              )}
              <strong className="island-card-title">{activity.title}</strong>
            </div>
          </div>

          <div className="island-card-top-btns">
            {!compactHeader && hasSavedPos && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onResetPosition}
                title="Сбросить позицию по центру"
              >
                <LocateFixed size={13} />
              </button>
            )}
            <button
              type="button"
              className="island-icon-btn"
              onClick={() => {
                onOpenItem(activity.id);
                onCollapse();
              }}
              title="Открыть статистику и правила"
            >
              <ExternalLink size={13} />
            </button>
            <button
              type="button"
              className="island-icon-btn danger"
              onClick={() => onUnpinFromIsland(activity.id)}
              title="Убрать из Dynamic Island"
            >
              <X size={13} />
            </button>
            {!compactHeader && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onCollapse}
                title="Свернуть"
              >
                <ChevronUp size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="island-card-metrics">
          <div className="island-card-clock-wrap">
            <span className="island-card-clock" style={{ color: actColor }}>
              {actClockStr}
            </span>
            <span
              className="island-status-tag"
              style={
                actMatchedNow
                  ? {
                      color: actColor,
                      borderColor: `${actColor}44`,
                      background: `${actColor}18`,
                    }
                  : {
                      color: 'rgba(243, 244, 246, 0.72)',
                      borderColor: 'rgba(255, 255, 255, 0.16)',
                      background: 'rgba(255, 255, 255, 0.06)',
                    }
              }
            >
              {actStatusLabel}
            </span>
          </div>

          <div className="island-totals">
            <span>
              Месяц: <strong>{formatTotalWorkCompact(actMonthMs)}</strong>
            </span>
            <span>
              Всего:{' '}
              <strong>{formatTotalWorkCompact(activity.totalMs)}</strong>
            </span>
          </div>
        </div>

        <div className="island-controls">
          <button
            type="button"
            className="island-ctrl-btn"
            style={
              !activity.trackingEnabled
                ? { color: actColor, borderColor: `${actColor}55` }
                : undefined
            }
            onClick={() =>
              onUpdateActivity(activity.id, {
                trackingEnabled: !activity.trackingEnabled,
              })
            }
          >
            {activity.trackingEnabled ? (
              <>
                <Pause size={13} />
                <span>Пауза трекинга</span>
              </>
            ) : (
              <>
                <Play size={13} />
                <span>Включить трекинг</span>
              </>
            )}
          </button>

          {actMatchedNow && focusTracker.current && (
            <span
              className="island-active-app-chip"
              title={focusTracker.current.title || focusTracker.current.processName}
            >
              <span
                className="island-live-dot pulsing"
                style={{ backgroundColor: actColor }}
              />
              <span>{focusTracker.current.processName}</span>
            </span>
          )}
        </div>
      </div>
    );
  };

  const renderTimerSection = (timer: TimerNode, compactHeader: boolean) => {
    const pathLabel = getPathLabel(timer);
    const metrics = getTimerMetrics(timer, now);
    const color = timer.accentColor || '#38bdf8';

    return (
      <div
        className={`island-section ${metrics.isAlarming ? 'is-timer-alarming' : ''}`}
        style={{ '--timer-accent': color } as React.CSSProperties}
      >
        {timers.length > 1 && (
          <div className="island-switcher">
            {timers.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`island-switch-btn ${
                  item.id === timer.id ? 'active' : ''
                }`}
                onClick={() => setSelectedTimerId(item.id)}
              >
                <span>{item.icon || '⏳'}</span>
                <span>{item.title}</span>
              </button>
            ))}
          </div>
        )}

        <div
          className={`island-card-header ${
            !compactHeader ? 'island-drag-handle' : ''
          }`}
          onPointerDown={!compactHeader ? onPointerDown : undefined}
          title={!compactHeader ? 'Перетащить Dynamic Island' : undefined}
        >
          <div className="island-card-title-wrap">
            <span
              className={`island-card-emoji ${
                metrics.isAlarming ? 'island-ringing-icon' : ''
              }`}
              style={{ color }}
            >
              {metrics.isAlarming ? (
                <Volume2 size={16} />
              ) : (
                timer.icon ||
                (metrics.isCountdown ? <Hourglass size={16} /> : <Timer size={16} />)
              )}
            </span>
            <div className="island-card-titles">
              {pathLabel && (
                <span className="island-card-path" style={{ color }}>
                  {pathLabel}
                </span>
              )}
              <strong className="island-card-title">{timer.title}</strong>
            </div>
          </div>

          <div className="island-card-top-btns">
            {!compactHeader && hasSavedPos && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onResetPosition}
                title="Сбросить позицию по центру"
              >
                <LocateFixed size={13} />
              </button>
            )}
            <button
              type="button"
              className="island-icon-btn"
              onClick={() => {
                onOpenItem(timer.id);
                onCollapse();
              }}
              title="Настройки таймера и звука"
            >
              <ExternalLink size={13} />
            </button>
            <button
              type="button"
              className="island-icon-btn danger"
              onClick={() => onUnpinFromIsland(timer.id)}
              title="Убрать из Dynamic Island"
            >
              <X size={13} />
            </button>
            {!compactHeader && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onCollapse}
                title="Свернуть"
              >
                <ChevronUp size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="island-card-metrics">
          <div className="island-card-clock-wrap">
            <span className="island-card-clock" style={{ color }}>
              {metrics.clockStr}
            </span>
            <span
              className="island-status-tag"
              style={{
                color,
                borderColor: `${color}44`,
                background: `${color}18`,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              {metrics.isAlarming && renderSoundBars(color)}
              <span>
                {metrics.isAlarming
                  ? 'Звучит сигнал!'
                  : metrics.isRunning
                    ? metrics.isCountdown
                      ? 'Отсчёт'
                      : 'Идёт'
                    : timer.status === 'paused'
                      ? 'Пауза'
                      : metrics.isCountdown
                        ? 'Таймер'
                        : 'Секундомер'}
              </span>
            </span>
          </div>

          <div className="island-totals">
            <span>
              {metrics.isCountdown ? (
                <>
                  Цель: <strong>{formatTimerClock(metrics.targetMs)}</strong>
                </>
              ) : (
                <strong>Секундомер</strong>
              )}
            </span>
          </div>
        </div>

        {metrics.isCountdown && (
          <div className="island-progress-bar">
            <div
              className="island-progress-fill"
              style={{
                width: `${metrics.progressPct}%`,
                backgroundColor: color,
              }}
            />
          </div>
        )}

        <div className="island-controls">
          {metrics.isAlarming ? (
            <button
              type="button"
              className="island-ctrl-btn"
              style={{ color, borderColor: `${color}66` }}
              onClick={() =>
                onUpdateTimer(timer.id, createTimerDismissAlarmPatch())
              }
            >
              <Check size={13} />
              <span>ОК</span>
            </button>
          ) : metrics.isRunning ? (
            <button
              type="button"
              className="island-ctrl-btn"
              onClick={() => {
                const ts = Date.now();
                setNow(ts);
                onUpdateTimer(timer.id, createTimerPausePatch(timer, ts));
              }}
            >
              <Pause size={13} />
              <span>Пауза</span>
            </button>
          ) : (
            <button
              type="button"
              className="island-ctrl-btn"
              style={{ color, borderColor: `${color}55` }}
              onClick={() => {
                const ts = Date.now();
                setNow(ts);
                onUpdateTimer(timer.id, createTimerStartPatch(ts));
              }}
            >
              <Play size={13} />
              <span>{timer.status === 'paused' ? 'Далее' : 'Старт'}</span>
            </button>
          )}

          {(metrics.currentElapsedMs > 0 || timer.status === 'paused') && (
            <button
              type="button"
              className="island-ctrl-btn"
              onClick={() => {
                setNow(Date.now());
                onUpdateTimer(timer.id, createTimerResetPatch());
              }}
            >
              <RotateCcw size={13} />
              <span>Сброс</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderReminderSection = (
    reminder: ReminderNode,
    compactHeader: boolean
  ) => {
    const pathLabel = getPathLabel(reminder);
    const metrics = getReminderMetrics(reminder);
    const color = reminder.accentColor || '#22d3ee';

    return (
      <div
        className={`island-section ${metrics.isAlarming ? 'is-timer-alarming' : ''}`}
        style={{ '--timer-accent': color } as React.CSSProperties}
      >
        {reminders.length > 1 && (
          <div className="island-switcher">
            {reminders.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`island-switch-btn ${
                  item.id === reminder.id ? 'active' : ''
                }`}
                onClick={() => setSelectedReminderId(item.id)}
              >
                <span>{item.icon || '💧'}</span>
                <span>{item.title}</span>
              </button>
            ))}
          </div>
        )}

        <div
          className={`island-card-header ${
            !compactHeader ? 'island-drag-handle' : ''
          }`}
          onPointerDown={!compactHeader ? onPointerDown : undefined}
          title={!compactHeader ? 'Перетащить Dynamic Island' : undefined}
        >
          <div className="island-card-title-wrap">
            <span
              className={`island-card-emoji ${
                metrics.isAlarming ? 'island-ringing-icon' : ''
              }`}
              style={{ color }}
            >
              {metrics.isAlarming ? (
                <Volume2 size={16} />
              ) : (
                reminder.icon || <BellRing size={16} />
              )}
            </span>
            <div className="island-card-titles">
              {pathLabel && (
                <span className="island-card-path" style={{ color }}>
                  {pathLabel}
                </span>
              )}
              <strong className="island-card-title">{reminder.title}</strong>
            </div>
          </div>

          <div className="island-card-top-btns">
            {!compactHeader && hasSavedPos && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onResetPosition}
                title="Сбросить позицию по центру"
              >
                <LocateFixed size={13} />
              </button>
            )}
            <button
              type="button"
              className="island-icon-btn"
              onClick={() => {
                onOpenItem(reminder.id);
                onCollapse();
              }}
              title="Настройки напоминания"
            >
              <ExternalLink size={13} />
            </button>
            <button
              type="button"
              className="island-icon-btn danger"
              onClick={() => onUnpinFromIsland(reminder.id)}
              title="Убрать из Dynamic Island"
            >
              <X size={13} />
            </button>
            {!compactHeader && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onCollapse}
                title="Свернуть"
              >
                <ChevronUp size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="island-card-metrics">
          <div className="island-card-clock-wrap">
            <span className="island-card-clock" style={{ color }}>
              {metrics.clockStr}
            </span>
            <span
              className="island-status-tag"
              style={{
                color,
                borderColor: `${color}44`,
                background: `${color}18`,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              {metrics.isAlarming && renderSoundBars(color)}
              <span>
                {metrics.isAlarming
                  ? 'Пора!'
                  : !reminder.enabled
                    ? 'Выкл'
                    : metrics.isIdlePaused
                      ? 'Отошёл'
                      : 'Активен'}
              </span>
            </span>
          </div>

          <div className="island-totals">
            <span>
              Цикл: <strong>{reminder.intervalMinutes} мин</strong>
            </span>
            <span>
              Раз: <strong>{reminder.completedCount || 0}</strong>
            </span>
          </div>
        </div>

        <div className="island-progress-bar">
          <div
            className="island-progress-fill"
            style={{
              width: `${metrics.progressPct}%`,
              backgroundColor: color,
            }}
          />
        </div>

        <div className="island-controls">
          {metrics.isAlarming ? (
            <button
              type="button"
              className="island-ctrl-btn"
              style={{ color, borderColor: `${color}66` }}
              onClick={() =>
                onUpdateReminder(
                  reminder.id,
                  createReminderConfirmPatch(reminder)
                )
              }
            >
              <Check size={13} />
              <span>Сделано</span>
            </button>
          ) : (
            <button
              type="button"
              className="island-ctrl-btn"
              style={
                !reminder.enabled
                  ? { color, borderColor: `${color}55` }
                  : undefined
              }
              onClick={() =>
                onUpdateReminder(reminder.id, { enabled: !reminder.enabled })
              }
            >
              {reminder.enabled ? <Pause size={13} /> : <Play size={13} />}
              <span>{reminder.enabled ? 'Пауза' : 'Включить'}</span>
            </button>
          )}

          {metrics.elapsedMs > 0 && !metrics.isAlarming && (
            <button
              type="button"
              className="island-ctrl-btn"
              onClick={() =>
                onUpdateReminder(reminder.id, createReminderResetPatch())
              }
            >
              <RotateCcw size={13} />
              <span>Сброс</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderCounterSection = (counter: CounterNode, compactHeader: boolean) => {
    const pathLabel = getPathLabel(counter);
    const color = counter.accentColor || '#38bdf8';
    const val = counter.dailyCounts[todayKey] ?? 0;
    const step = Math.max(1, counter.step || 1);
    const unitSuffix = counter.unit ? ` ${counter.unit}` : '';
    const goalPct =
      counter.dailyGoal && counter.dailyGoal > 0
        ? Math.min(100, Math.round((val / counter.dailyGoal) * 100))
        : null;
    const isAlarming = Boolean(counter.reminderAlarming);

    return (
      <div
        className={`island-section ${isAlarming ? 'is-timer-alarming' : ''}`}
        style={{ '--timer-accent': color } as React.CSSProperties}
      >
        {counters.length > 1 && (
          <div className="island-switcher">
            {counters.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`island-switch-btn ${
                  item.id === counter.id ? 'active' : ''
                }`}
                onClick={() => setSelectedCounterId(item.id)}
              >
                <span>{item.icon || '💧'}</span>
                <span>{item.title}</span>
              </button>
            ))}
          </div>
        )}

        <div
          className={`island-card-header ${
            !compactHeader ? 'island-drag-handle' : ''
          }`}
          onPointerDown={!compactHeader ? onPointerDown : undefined}
          title={!compactHeader ? 'Перетащить Dynamic Island' : undefined}
        >
          <div className="island-card-title-wrap">
            <span className="island-card-emoji" style={{ color }}>
              {counter.icon || <Droplets size={16} />}
            </span>
            <div className="island-card-titles">
              {pathLabel && (
                <span className="island-card-path" style={{ color }}>
                  {pathLabel}
                </span>
              )}
              <strong className="island-card-title">{counter.title}</strong>
            </div>
          </div>

          <div className="island-card-top-btns">
            {!compactHeader && hasSavedPos && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onResetPosition}
                title="Сбросить позицию по центру"
              >
                <LocateFixed size={13} />
              </button>
            )}
            <button
              type="button"
              className="island-icon-btn"
              onClick={() => {
                onOpenItem(counter.id);
                onCollapse();
              }}
              title="Настройки счётчика"
            >
              <ExternalLink size={13} />
            </button>
            <button
              type="button"
              className="island-icon-btn danger"
              onClick={() => onUnpinFromIsland(counter.id)}
              title="Убрать из Dynamic Island"
            >
              <X size={13} />
            </button>
            {!compactHeader && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onCollapse}
                title="Свернуть"
              >
                <ChevronUp size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="island-card-metrics">
          <div className="island-card-clock-wrap">
            <span className="island-card-clock" style={{ color }}>
              {val}
              {unitSuffix}
            </span>
            {counter.dailyGoal && (
              <span
                className="island-status-tag"
                style={{
                  color,
                  borderColor: `${color}44`,
                  background: `${color}18`,
                }}
              >
                {goalPct}%
              </span>
            )}
          </div>

          {counter.dailyGoal && (
            <div className="island-totals">
              <span>
                Цель:{' '}
                <strong>
                  {counter.dailyGoal}
                  {unitSuffix}
                </strong>
              </span>
            </div>
          )}
        </div>

        {goalPct !== null && (
          <div className="island-progress-bar">
            <div
              className="island-progress-fill"
              style={{ width: `${goalPct}%`, backgroundColor: color }}
            />
          </div>
        )}

        <div className="island-controls">
          <button
            type="button"
            className="island-ctrl-btn"
            style={{ color, borderColor: `${color}55` }}
            onClick={() => triggerCounterAdd(counter)}
          >
            <Plus size={13} />
            <span>
              +{step}
              {unitSuffix}
            </span>
          </button>
          <button
            type="button"
            className="island-ctrl-btn"
            disabled={val <= 0}
            onClick={() =>
              onUpdateCounter(counter.id, {
                dailyCounts: {
                  ...counter.dailyCounts,
                  [todayKey]: Math.max(0, val - step),
                },
              })
            }
          >
            <Minus size={13} />
            <span>
              -{step}
              {unitSuffix}
            </span>
          </button>
        </div>
      </div>
    );
  };

  const expandedSections: React.ReactNode[] = [];
  if (activePomodoro) {
    expandedSections.push(
      <React.Fragment key="pomo">
        {renderPomodoroSection(activePomodoro, isCombo)}
      </React.Fragment>
    );
  }
  if (activeActivity) {
    if (expandedSections.length > 0) {
      expandedSections.push(
        <div key="div-act" className="island-combo-section-divider" />
      );
    }
    expandedSections.push(
      <React.Fragment key="act">
        {renderActivitySection(activeActivity, isCombo)}
      </React.Fragment>
    );
  }
  if (activeTimer) {
    if (expandedSections.length > 0) {
      expandedSections.push(
        <div key="div-timer" className="island-combo-section-divider" />
      );
    }
    expandedSections.push(
      <React.Fragment key="timer">
        {renderTimerSection(activeTimer, isCombo)}
      </React.Fragment>
    );
  }
  if (activeReminder) {
    if (expandedSections.length > 0) {
      expandedSections.push(
        <div key="div-rem" className="island-combo-section-divider" />
      );
    }
    expandedSections.push(
      <React.Fragment key="reminder">
        {renderReminderSection(activeReminder, isCombo)}
      </React.Fragment>
    );
  }
  if (activeCounter) {
    if (expandedSections.length > 0) {
      expandedSections.push(
        <div key="div-counter" className="island-combo-section-divider" />
      );
    }
    expandedSections.push(
      <React.Fragment key="counter">
        {renderCounterSection(activeCounter, isCombo)}
      </React.Fragment>
    );
  }

  if (aiOpen) {
    const hasWidgetItems =
      items.length > 0 || Boolean(appLimitAlert) || Boolean(quickTimer);
    return (
      <div className="dynamic-island-card island-ai-card">
        <div
          className="island-combo-topbar island-drag-handle"
          onPointerDown={onPointerDown}
          title="Перетащить Dynamic Island"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {hasWidgetItems && onCloseAi && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onCloseAi}
                title="Назад к виджетам"
              >
                <ArrowLeft size={13} />
              </button>
            )}
            <Sparkles size={13} className="island-ai-sparkle" />
            <span className="island-combo-label" style={{ letterSpacing: '0.02em' }}>
              ИИ-чат
            </span>
          </div>
          <div className="island-card-top-btns">
            <button
              type="button"
              className="island-ai-model-pill"
              onClick={() => void toggleAiSettings()}
              title={`Модель: ${aiConfig.model} (нажмите для настройки)`}
            >
              Модель
            </button>
            {hasSavedPos && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onResetPosition}
                title="Сбросить позицию по центру"
              >
                <LocateFixed size={13} />
              </button>
            )}
            <button
              type="button"
              className="island-icon-btn"
              onClick={onCollapse}
              title="Свернуть"
            >
              <ChevronUp size={14} />
            </button>
          </div>
        </div>

        {aiSettingsOpen && (
          <div className="island-ai-settings">
            <div className="island-ai-settings-row">
              <input
                type="text"
                className="island-ai-mini-input"
                value={aiModelDraft}
                onFocus={() => onRequestWindowFocus?.()}
                onChange={(e) => setAiModelDraft(e.target.value)}
                placeholder="gemma4:12b"
              />
              <input
                type="text"
                className="island-ai-mini-input"
                value={aiUrlDraft}
                onFocus={() => onRequestWindowFocus?.()}
                onChange={(e) => setAiUrlDraft(e.target.value)}
                placeholder="http://127.0.0.1:11434"
              />
              <button
                type="button"
                className="island-quick-chip is-primary"
                onClick={saveAiSettings}
              >
                ОК
              </button>
            </div>
            {aiModels.length > 0 && (
              <div className="island-ai-quick-chips">
                {aiModels.slice(0, 6).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`island-ai-chip ${m === aiModelDraft ? 'is-active' : ''}`}
                    onClick={() => setAiModelDraft(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {aiSourceText && !hasAiResponseBox && (
          <div className="island-ai-source-bar">
            <span className="island-ai-source-text" title={aiSourceText}>
              {aiSourceText}
            </span>
            <button
              type="button"
              className="island-icon-btn"
              onClick={() => setAiSourceText('')}
              title="Убрать выделенный текст"
            >
              <X size={11} />
            </button>
          </div>
        )}

        {hasAiResponseBox && (
          <div ref={aiResponseRef} className="island-ai-chat-feed">
            {aiSentPrompt && (
              <div className="island-ai-user-msg">{aiSentPrompt}</div>
            )}
            <div className={`island-ai-assistant-msg ${aiError ? 'is-error' : ''}`}>
              {aiError ? (
                aiError
              ) : (
                <>
                  {aiResponse}
                  {aiStreaming && <span className="island-ai-cursor">▍</span>}
                </>
              )}
            </div>
            {!aiStreaming && (
              <div className="island-ai-msg-actions">
                {aiResponse && onApplyToWindow && (
                  <button
                    type="button"
                    className="island-ai-apply-btn"
                    onClick={() => void onApplyToWindow(aiResponse)}
                    title="Вставить в активное окно (Ctrl+Enter)"
                  >
                    <CornerDownLeft size={11} />
                    <span>{aiSourceText ? 'Заменить' : 'Вставить'}</span>
                  </button>
                )}
                {aiResponse && (
                  <button
                    type="button"
                    className="island-icon-btn"
                    onClick={() => {
                      void navigator.clipboard?.writeText(aiResponse);
                      setAiCopied(true);
                      window.setTimeout(() => setAiCopied(false), 1200);
                    }}
                    title="Копировать"
                  >
                    {aiCopied ? <Check size={11} /> : <Copy size={11} />}
                  </button>
                )}
                <button
                  type="button"
                  className="island-icon-btn"
                  onClick={clearAiResponse}
                  title="Очистить"
                >
                  <X size={12} />
                </button>
              </div>
            )}
          </div>
        )}

        <form
          className="island-ai-input-row"
          onSubmit={(e) => {
            e.preventDefault();
            void submitAiPrompt();
          }}
        >
          <input
            ref={aiInputRef}
            type="text"
            className="island-ai-input"
            value={aiPrompt}
            onFocus={() => onRequestWindowFocus?.()}
            onPointerDown={(e) => {
              e.stopPropagation();
              onRequestWindowFocus?.();
            }}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder={
              aiSourceText ? 'Что сделать с текстом?..' : 'Спросить...'
            }
          />
          {aiStreaming ? (
            <button
              type="button"
              className="island-ai-send-btn is-stop"
              onClick={stopAiStream}
              title="Остановить генерацию"
            >
              <Square size={10} />
            </button>
          ) : (
            <button
              type="submit"
              className="island-ai-send-btn"
              disabled={!aiPrompt.trim()}
              title="Отправить (Enter)"
            >
              <Send size={11} />
            </button>
          )}
        </form>

        {!hasAiResponseBox && !aiSettingsOpen && (
          <div className="island-ai-quick-chips">
            {aiSourceText
              ? [
                  {
                    label: 'Ошибки',
                    prompt:
                      'Проверь и исправь орфографические, пунктуационные и грамматические ошибки',
                  },
                  {
                    label: 'Перефразируй',
                    prompt: 'Перефразируй текст естественнее и яснее',
                  },
                  {
                    label: 'Короче',
                    prompt: 'Сократи текст, сохранив главный смысл',
                  },
                  {
                    label: 'Переведи',
                    prompt:
                      'Переведи текст (если он на русском — на английский, иначе — на русский)',
                  },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    className="island-ai-chip"
                    onClick={() => void submitAiPrompt(chip.prompt)}
                  >
                    {chip.label}
                  </button>
                ))
              : [
                  {
                    label: 'Переведи',
                    prefix: 'Переведи на русский (или английский): ',
                  },
                  {
                    label: '5 шагов',
                    prefix: 'Разбей задачу на 5 шагов: ',
                  },
                  {
                    label: 'Перефразируй',
                    prefix: 'Перефразируй кратко и ясно: ',
                  },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    className="island-ai-chip"
                    onClick={() => {
                      onRequestWindowFocus?.();
                      setAiPrompt((prev) =>
                        prev.trim()
                          ? `${chip.prefix}${prev.trim()}`
                          : chip.prefix
                      );
                      aiInputRef.current?.focus();
                    }}
                  >
                    {chip.label}
                  </button>
                ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`dynamic-island-card ${pomoIsBreak ? 'is-break' : ''} ${
        isCombo ? 'is-combo' : ''
      } ${singleAlarmColor ? 'is-alarming' : ''}`}
      style={
        singleAlarmColor
          ? ({ '--timer-accent': singleAlarmColor } as React.CSSProperties)
          : undefined
      }
    >
      {(isCombo || (items.length === 0 && quickTimer)) && (
        <div
          className="island-combo-topbar island-drag-handle"
          onPointerDown={onPointerDown}
          title="Перетащить Dynamic Island"
        >
          <span className="island-combo-label">
            {comboLabel || 'Быстрый таймер'}
          </span>
          <div className="island-card-top-btns">
            {onOpenAi && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onOpenAi}
                title="Открыть ИИ-чат Ollama (Shift+Alt+A)"
              >
                <Sparkles size={13} />
              </button>
            )}
            {hasSavedPos && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={onResetPosition}
                title="Сбросить позицию по центру"
              >
                <LocateFixed size={13} />
              </button>
            )}
            <button
              type="button"
              className="island-icon-btn"
              onClick={onCollapse}
              title="Свернуть"
            >
              <ChevronUp size={14} />
            </button>
          </div>
        </div>
      )}

      {appLimitAlert && (
        <div
          className="island-section is-timer-alarming"
          style={{
            '--timer-accent': '#f87171',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          } as React.CSSProperties}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <ShieldAlert
              size={15}
              className={appLimitAlert.dismissible === false ? 'island-ringing-icon' : ''}
              style={{ color: '#f87171', flexShrink: 0 }}
            />
            <span style={{ fontSize: 12, color: '#f3f4f6' }}>
              {appLimitAlert.dismissible === false
                ? `Закройте ${appLimitAlert.label} — лимит (${appLimitAlert.limitMinutes} мин) исчерпан`
                : `Лимит ${appLimitAlert.label} (${appLimitAlert.limitMinutes} мин) исчерпан`}
            </span>
          </div>
          {appLimitAlert.dismissible !== false && onDismissAppLimitAlert && (
            <button
              type="button"
              className="island-ctrl-btn"
              style={{ color: '#f87171', borderColor: 'rgba(248, 113, 113, 0.5)' }}
              onClick={onDismissAppLimitAlert}
            >
              <Check size={12} />
              <span>ОК</span>
            </button>
          )}
        </div>
      )}

      {expandedSections}

      <div
        className={`island-quick-timer-bar ${quickIsAlarming ? 'is-alarming' : ''}`}
        style={
          quickIsAlarming
            ? ({ '--timer-accent': quickColor } as React.CSSProperties)
            : undefined
        }
        onWheel={handleQuickWheel}
        title="Быстрый одноразовый таймер · колёсико мыши меняет минуты"
      >
        <span className="island-quick-label">
          <Zap size={12} style={{ color: quickColor }} />
          <span>Быстрый</span>
        </span>

        {!quickTimer ? (
          <div className="island-quick-presets">
            {[5, 15, 25].map((mins) => (
              <button
                key={mins}
                type="button"
                className="island-quick-chip"
                onClick={() => startQuickTimerMinutes(mins)}
                title={`Запустить на ${mins} мин`}
              >
                {mins}м
              </button>
            ))}
            <button
              type="button"
              className="island-quick-chip is-custom"
              onClick={() => startQuickTimerMinutes(customQuickMin)}
              title="Колёсико мыши — выбрать минуты, клик — старт"
            >
              {customQuickMin}м ↕
            </button>
          </div>
        ) : (
          <div className="island-quick-live-row">
            <span
              className="island-quick-clock"
              style={{ color: quickColor }}
            >
              {quickIsAlarming ? 'Время вышло!' : quickClockStr}
            </span>
            {!quickIsAlarming && (
              <button
                type="button"
                className="island-quick-chip"
                onClick={() => adjustQuickTimerMinutes(1)}
                title="Добавить +1 мин (или прокрутите колёсико)"
              >
                +1м
              </button>
            )}
            <button
              type="button"
              className="island-quick-chip is-primary"
              onClick={toggleQuickTimer}
              title={
                quickIsAlarming
                  ? 'ОК'
                  : quickIsRunning
                    ? 'Пауза'
                    : 'Продолжить'
              }
            >
              {quickIsAlarming ? (
                <>
                  <Check size={11} />
                  <span>ОК</span>
                </>
              ) : quickIsRunning ? (
                <Pause size={11} />
              ) : (
                <Play size={11} />
              )}
            </button>
            {!quickIsAlarming && (
              <button
                type="button"
                className="island-icon-btn"
                onClick={() => onChangeQuickTimer?.(null)}
                title="Сбросить быстрый таймер"
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
