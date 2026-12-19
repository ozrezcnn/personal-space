import type { TimerNode } from '../types';
import { getPomodoroSoundSettings, playPomodoroSound } from './pomodoroSound';
import { formatTimerClock } from './relativeTime';

export type TimerPatch = Partial<
  Pick<
    TimerNode,
    | 'title'
    | 'icon'
    | 'accentColor'
    | 'coverImage'
    | 'mode'
    | 'targetMs'
    | 'status'
    | 'accumulatedMs'
    | 'runStartedAt'
    | 'isAlarming'
    | 'soundEnabled'
    | 'soundId'
    | 'soundVolume'
  >
>;

export function getTimerSoundConfig(timer: TimerNode) {
  const fallback = getPomodoroSoundSettings();
  return {
    enabled: timer.soundEnabled ?? fallback.enabled,
    soundId: timer.soundId ?? fallback.soundId,
    volume: timer.soundVolume ?? fallback.volume,
  };
}

export function playTimerSound(timer: TimerNode): void {
  const cfg = getTimerSoundConfig(timer);
  playPomodoroSound(cfg);
}

export function getTimerMetrics(timer: TimerNode, now: number) {
  const isRunning = timer.status === 'running';
  const isCountdown = timer.mode === 'countdown';
  const targetMs = Math.max(1000, timer.targetMs || 60_000);
  const liveRunMs =
    isRunning && timer.runStartedAt ? Math.max(0, now - timer.runStartedAt) : 0;
  const currentElapsedMs = timer.accumulatedMs + liveRunMs;
  const remainingMs = isCountdown ? Math.max(0, targetMs - currentElapsedMs) : 0;
  const displayMs = isCountdown
    ? Math.ceil(remainingMs / 1000) * 1000
    : currentElapsedMs;
  const progressPct = isCountdown
    ? Math.min(100, Math.round((currentElapsedMs / targetMs) * 100))
    : 0;
  const isAlarming = Boolean(timer.isAlarming);

  return {
    isRunning,
    isCountdown,
    targetMs,
    currentElapsedMs,
    remainingMs,
    displayMs,
    progressPct,
    isAlarming,
    clockStr: formatTimerClock(displayMs),
  };
}

export function checkTimerTickCompletion(
  timer: TimerNode,
  now: number,
  notifiedIds: Set<string>,
  onUpdate: (id: string, patch: TimerPatch, shouldPlaySound?: boolean) => void
): void {
  if (timer.status !== 'running' || !timer.runStartedAt) {
    if (timer.status === 'idle') {
      notifiedIds.delete(timer.id);
    }
    return;
  }

  if (timer.mode !== 'countdown') return;

  const targetMs = Math.max(1000, timer.targetMs || 60_000);
  const elapsed = timer.accumulatedMs + Math.max(0, now - timer.runStartedAt);

  if (elapsed >= targetMs && !notifiedIds.has(timer.id)) {
    notifiedIds.add(timer.id);
    const cfg = getTimerSoundConfig(timer);
    const shouldAlarm = cfg.enabled && cfg.volume > 0;
    onUpdate(
      timer.id,
      {
        status: 'idle',
        accumulatedMs: 0,
        runStartedAt: undefined,
        isAlarming: true,
      },
      shouldAlarm
    );
  }
}

export function createTimerStartPatch(ts: number): TimerPatch {
  return {
    status: 'running',
    runStartedAt: ts,
    isAlarming: false,
  };
}

export function createTimerPausePatch(timer: TimerNode, ts: number): TimerPatch {
  const elapsed =
    timer.accumulatedMs +
    (timer.status === 'running' && timer.runStartedAt
      ? Math.max(0, ts - timer.runStartedAt)
      : 0);
  return {
    status: 'paused',
    accumulatedMs: elapsed,
    runStartedAt: undefined,
  };
}

export function createTimerResetPatch(): TimerPatch {
  return {
    status: 'idle',
    accumulatedMs: 0,
    runStartedAt: undefined,
    isAlarming: false,
  };
}

export function createTimerDismissAlarmPatch(): TimerPatch {
  return {
    isAlarming: false,
  };
}
