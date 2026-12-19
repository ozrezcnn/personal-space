import type { PomodoroNode, PomodoroSession } from '../types';
import { getPomodoroSoundSettings, playPomodoroSound } from './pomodoroSound';

export type PomodoroPatch = Partial<
  Pick<
    PomodoroNode,
    | 'mode'
    | 'status'
    | 'accumulatedMs'
    | 'runStartedAt'
    | 'totalFocusMs'
    | 'history'
    | 'waitingForFocus'
  >
>;

export function getPomodoroMetrics(pomodoro: PomodoroNode, now: number) {
  const isRunning = pomodoro.status === 'running';
  const isBreak = pomodoro.mode === 'break';
  const focusTargetMs = Math.max(1, pomodoro.focusMinutes) * 60_000;
  const breakTargetMs = Math.max(1, pomodoro.breakMinutes) * 60_000;
  const liveRunMs =
    isRunning && pomodoro.runStartedAt
      ? Math.max(0, now - pomodoro.runStartedAt)
      : 0;
  const currentElapsedMs = pomodoro.accumulatedMs + liveRunMs;
  const remainingBreakMs = Math.max(0, breakTargetMs - currentElapsedMs);
  const liveTotalFocusMs =
    pomodoro.totalFocusMs + (!isBreak ? currentElapsedMs : 0);

  return {
    isRunning,
    isBreak,
    focusTargetMs,
    breakTargetMs,
    currentElapsedMs,
    remainingBreakMs,
    liveTotalFocusMs,
  };
}

export function buildCommitFocusPatch(
  pomodoro: PomodoroNode,
  ts: number
): Pick<PomodoroNode, 'totalFocusMs' | 'history'> {
  const isRunning = pomodoro.status === 'running';
  const elapsed =
    pomodoro.accumulatedMs +
    (isRunning && pomodoro.runStartedAt
      ? Math.max(0, ts - pomodoro.runStartedAt)
      : 0);
  if (pomodoro.mode !== 'focus' || elapsed < 1000) {
    return {
      totalFocusMs: pomodoro.totalFocusMs,
      history: pomodoro.history,
    };
  }
  const session: PomodoroSession = {
    id: `pomo-${ts.toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    kind: 'focus',
    startedAt: ts - elapsed,
    endedAt: ts,
    durationMs: elapsed,
  };
  return {
    totalFocusMs: pomodoro.totalFocusMs + elapsed,
    history: [session, ...pomodoro.history],
  };
}

export function checkPomodoroTickCompletion(
  pomodoro: PomodoroNode,
  now: number,
  focusNotifiedIds: Set<string>,
  onUpdate: (id: string, patch: PomodoroPatch) => void
): void {
  if (pomodoro.status !== 'running' || !pomodoro.runStartedAt) {
    if (pomodoro.status === 'idle') {
      focusNotifiedIds.delete(pomodoro.id);
    }
    return;
  }

  const isBreak = pomodoro.mode === 'break';
  const focusTargetMs = Math.max(1, pomodoro.focusMinutes) * 60_000;
  const breakTargetMs = Math.max(1, pomodoro.breakMinutes) * 60_000;
  const elapsed = pomodoro.accumulatedMs + Math.max(0, now - pomodoro.runStartedAt);

  if (isBreak && elapsed >= breakTargetMs) {
    playPomodoroSound();
    const session: PomodoroSession = {
      id: `pomo-${now.toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      kind: 'break',
      startedAt: now - elapsed,
      endedAt: now,
      durationMs: breakTargetMs,
    };
    onUpdate(pomodoro.id, {
      mode: 'focus',
      status: 'idle',
      accumulatedMs: 0,
      runStartedAt: undefined,
      history: [session, ...pomodoro.history],
    });
  } else if (
    !isBreak &&
    !focusNotifiedIds.has(pomodoro.id) &&
    elapsed >= focusTargetMs
  ) {
    focusNotifiedIds.add(pomodoro.id);
    const soundCfg = getPomodoroSoundSettings();
    if (soundCfg.playOnFocusTarget) {
      playPomodoroSound();
    }
  }
}

export function createStartPatch(ts: number): PomodoroPatch {
  return { status: 'running', runStartedAt: ts, waitingForFocus: false };
}

export function createPausePatch(
  pomodoro: PomodoroNode,
  ts: number,
  waitingForFocus = false
): PomodoroPatch {
  const elapsed =
    pomodoro.accumulatedMs +
    (pomodoro.status === 'running' && pomodoro.runStartedAt
      ? Math.max(0, ts - pomodoro.runStartedAt)
      : 0);
  return {
    status: 'paused',
    accumulatedMs: elapsed,
    runStartedAt: undefined,
    waitingForFocus,
  };
}

export function createFinishFocusPatch(
  pomodoro: PomodoroNode,
  ts: number
): PomodoroPatch {
  return {
    mode: 'focus',
    status: 'idle',
    accumulatedMs: 0,
    runStartedAt: undefined,
    waitingForFocus: false,
    ...buildCommitFocusPatch(pomodoro, ts),
  };
}

export function createStartBreakPatch(
  pomodoro: PomodoroNode,
  ts: number
): PomodoroPatch {
  return {
    mode: 'break',
    status: 'running',
    accumulatedMs: 0,
    runStartedAt: ts,
    waitingForFocus: false,
    ...buildCommitFocusPatch(pomodoro, ts),
  };
}

export function createEndBreakPatch(): PomodoroPatch {
  return {
    mode: 'focus',
    status: 'idle',
    accumulatedMs: 0,
    runStartedAt: undefined,
    waitingForFocus: false,
  };
}
