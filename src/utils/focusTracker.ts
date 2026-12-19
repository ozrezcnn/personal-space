import { useSyncExternalStore } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { FocusRule } from '../types';

export interface ActiveAppInfo {
  processName: string;
  title: string;
  url: string;
  lastSeenAt: number;
}

export interface FocusTrackerSnapshot {
  current: ActiveAppInfo | null;
  recent: ActiveAppInfo[];
}

const EMPTY_SNAPSHOT: FocusTrackerSnapshot = {
  current: null,
  recent: [],
};

let snapshot: FocusTrackerSnapshot = EMPTY_SNAPSHOT;
const listeners = new Set<() => void>();
let initialized = false;

const notify = () => {
  listeners.forEach((l) => l());
};

const isTauri = () =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

function ensureInitialized() {
  if (initialized || !isTauri()) return;
  initialized = true;

  invoke<FocusTrackerSnapshot>('get_focus_tracker_state')
    .then((initial) => {
      if (initial) {
        snapshot = initial;
        notify();
      }
    })
    .catch(() => {});

  listen<FocusTrackerSnapshot>('foreground-app-changed', (event) => {
    snapshot = event.payload;
    notify();
  }).catch(() => {});
}

export function useFocusTrackerState(): FocusTrackerSnapshot {
  ensureInitialized();
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
    () => EMPTY_SNAPSHOT
  );
}

export async function clearRecentTrackedApps(): Promise<void> {
  if (!isTauri()) return;
  try {
    const next = await invoke<FocusTrackerSnapshot>('clear_recent_apps');
    snapshot = next;
    notify();
  } catch {
    // Ignore
  }
}

export function matchesSingleRule(
  current: ActiveAppInfo,
  rule: FocusRule
): boolean {
  const proc = rule.processName?.trim().toLowerCase();
  const kw = rule.keyword?.trim().toLowerCase();
  if (!proc && !kw) return false;

  if (proc && current.processName.toLowerCase() !== proc) {
    return false;
  }

  if (kw) {
    const inTitle = current.title.toLowerCase().includes(kw);
    const inUrl = current.url.toLowerCase().includes(kw);
    if (!inTitle && !inUrl) return false;
  }

  return true;
}

export function isFocusMatched(
  current: ActiveAppInfo | null,
  trackedApps?: string[],
  trackedRules?: FocusRule[]
): boolean {
  if (!current) return false;
  const curName = current.processName.toLowerCase();
  if (trackedApps && trackedApps.some((a) => a.toLowerCase() === curName)) {
    return true;
  }
  if (trackedRules && trackedRules.some((r) => matchesSingleRule(current, r))) {
    return true;
  }
  return false;
}

const MULTI_CONTEXT_PROCESSES = new Set([
  'telegram.exe',
  'discord.exe',
  'slack.exe',
  'whatsapp.exe',
  'viber.exe',
  'chrome.exe',
  'msedge.exe',
  'brave.exe',
  'opera.exe',
  'vivaldi.exe',
  'yandex.exe',
  'browser.exe',
  'firefox.exe',
  'zen.exe',
]);

const TRAILING_APP_SUFFIXES = [
  '— google chrome',
  '- google chrome',
  '— microsoft edge',
  '- microsoft edge',
  '— mozilla firefox',
  '- mozilla firefox',
  '— zen browser',
  '- zen browser',
  '— zen',
  '- zen',
  '— brave',
  '- brave',
  '— opera',
  '- opera',
  '— telegram',
  '- telegram',
  '— discord',
  '- discord',
];

/**
 * Strips dynamic unread counters like `(161)`, `[3]`, `- 155 пропущенных`
 * and browser suffixes so rules stay valid when counters change.
 */
export function extractStableKeyword(app: ActiveAppInfo): string {
  if (app.url) {
    try {
      const normalized = app.url.includes('://')
        ? app.url
        : `https://${app.url}`;
      const parsed = new URL(normalized);
      if (parsed.host) return parsed.host.toLowerCase().replace(/^www\./, '');
    } catch {
      const host = app.url.replace(/^https?:\/\//i, '').split('/')[0];
      if (host) return host.toLowerCase().replace(/^www\./, '');
    }
  }

  let text = app.title.trim();
  if (!text) return '';

  // Remove leading "(12) " or "[3] "
  text = text.replace(/^\s*(?:\(\d+\)|\[\d+\])\s+/, '');

  // Remove trailing browser/app names
  const lower = text.toLowerCase();
  for (const suffix of TRAILING_APP_SUFFIXES) {
    if (lower.endsWith(suffix)) {
      text = text.slice(0, text.length - suffix.length).trim();
      break;
    }
  }

  // Remove trailing counters like "– (161)", "- (161)", "(161)", "- 155 пропущенных"
  text = text
    .replace(/\s*[–—-]\s*\(\d+\)\s*$/u, '')
    .replace(/\s*\(\d+\)\s*$/u, '')
    .replace(/\s*[–—-]\s*\d+\s+\S+\s*$/u, '')
    .trim();

  return text;
}

export function shouldDefaultToKeywordRule(app: ActiveAppInfo): boolean {
  if (app.url) return true;
  return (
    MULTI_CONTEXT_PROCESSES.has(app.processName.toLowerCase()) &&
    extractStableKeyword(app).length > 0
  );
}

/**
 * Returns a clean, human-readable label for the active window/tab
 * (e.g. "tiktok.com", "youtube.com", chat title, or process name).
 */
export function getTrackedSourceLabel(app: ActiveAppInfo): string {
  if (app.url) {
    const kw = extractStableKeyword(app);
    if (kw) return kw;
  }
  if (MULTI_CONTEXT_PROCESSES.has(app.processName.toLowerCase())) {
    const kw = extractStableKeyword(app);
    if (kw) return kw;
  }
  return app.processName;
}
