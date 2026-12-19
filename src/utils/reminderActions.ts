import type { ReminderNode } from '../types';
import { getPomodoroSoundSettings, playPomodoroSound } from './pomodoroSound';
import { formatTimerClock } from './relativeTime';

export type ReminderPatch = Partial<
  Pick<
    ReminderNode,
    | 'title'
    | 'icon'
    | 'accentColor'
    | 'coverImage'
    | 'intervalMinutes'
    | 'idleThresholdSeconds'
    | 'requireActivity'
    | 'enabled'
    | 'accumulatedActiveMs'
    | 'isAlarming'
    | 'isPausedByIdle'
    | 'completedCount'
    | 'soundEnabled'
    | 'soundId'
    | 'soundVolume'
  >
>;

export function getReminderSoundConfig(reminder: ReminderNode) {
  const fallback = getPomodoroSoundSettings();
  return {
    enabled: reminder.soundEnabled ?? fallback.enabled,
    soundId: reminder.soundId ?? fallback.soundId,
    volume: reminder.soundVolume ?? fallback.volume,
  };
}

export function playReminderSound(reminder: ReminderNode): void {
  const cfg = getReminderSoundConfig(reminder);
  playPomodoroSound(cfg);
}

export function getReminderMetrics(reminder: ReminderNode) {
  const intervalMs = Math.max(1, reminder.intervalMinutes || 45) * 60_000;
  const elapsedMs = Math.min(intervalMs, Math.max(0, reminder.accumulatedActiveMs || 0));
  const remainingMs = Math.max(0, intervalMs - elapsedMs);
  const progressPct = Math.min(100, Math.round((elapsedMs / intervalMs) * 100));
  const isAlarming = Boolean(reminder.isAlarming);
  const isIdlePaused = Boolean(
    reminder.enabled && !isAlarming && reminder.requireActivity && reminder.isPausedByIdle
  );

  return {
    intervalMs,
    elapsedMs,
    remainingMs,
    progressPct,
    isAlarming,
    isIdlePaused,
    clockStr: formatTimerClock(Math.ceil(remainingMs / 1000) * 1000),
  };
}

export function createReminderConfirmPatch(reminder: ReminderNode): ReminderPatch {
  return {
    accumulatedActiveMs: 0,
    isAlarming: false,
    isPausedByIdle: false,
    completedCount: (reminder.completedCount || 0) + 1,
  };
}

export function createReminderResetPatch(): ReminderPatch {
  return {
    accumulatedActiveMs: 0,
    isAlarming: false,
    isPausedByIdle: false,
  };
}
