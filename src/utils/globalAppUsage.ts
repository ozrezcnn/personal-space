import { invoke } from '@tauri-apps/api/core';
import { isTauriEnv } from './crypto';
import { matchesSingleRule, type ActiveAppInfo } from './focusTracker';
import { toLocalDateKey } from './relativeTime';

const STORAGE_KEY = 'personal-space-global-app-usage-v1';
const DAILY_RETENTION_DAYS = 90;
const FLUSH_INTERVAL_MS = 5_000;
const MIN_ARCHIVE_MS = 10_000;

export interface AppLimitRule {
  id: string;
  label?: string;
  processName?: string;
  keyword?: string;
  keywords?: string[];
  dailyLimitMinutes: number;
  enabled: boolean;
}

export interface LimitSessionState {
  date: string;
  phase: 'first' | 'snoozed' | 'persistent';
  snoozedUntil?: number;
}

export interface GlobalAppUsageData {
  version: 1;
  daily: Record<string, Record<string, number>>; // YYYY-MM-DD -> { processName: ms }
  ruleDaily?: Record<string, Record<string, number>>; // YYYY-MM-DD -> { ruleId: ms }
  monthly: Record<string, Record<string, number>>; // YYYY-MM -> { processName: ms }
  limits?: Record<string, AppLimitRule>; // ruleId -> rule
  limitSessions?: Record<string, LimitSessionState>; // ruleId -> phase
}

const createEmpty = (): GlobalAppUsageData => ({
  version: 1,
  daily: {},
  ruleDaily: {},
  monthly: {},
  limits: {},
  limitSessions: {},
});

export function getAppLimitKeywords(rule: {
  keyword?: string;
  keywords?: string[];
}): string[] {
  if (rule.keywords && rule.keywords.length > 0) {
    return rule.keywords.map((k) => k.trim()).filter(Boolean);
  }
  const single = rule.keyword?.trim();
  return single ? [single] : [];
}

export function buildAppLimitId(
  processName?: string,
  keywords?: string | string[],
  label?: string
): string {
  const proc = (processName ?? '').trim().toLowerCase();
  const kwList = Array.isArray(keywords)
    ? keywords.map((k) => k.trim().toLowerCase()).filter(Boolean).sort()
    : (keywords ?? '')
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean)
        .sort();
  const lbl = (label ?? '').trim().toLowerCase();
  return lbl ? `${lbl}::${proc}::${kwList.join('|')}` : `${proc}::${kwList.join('|')}`;
}

export function formatAppLimitLabel(rule: {
  label?: string;
  processName?: string;
  keyword?: string;
  keywords?: string[];
}): string {
  const custom = rule.label?.trim();
  if (custom) return custom;
  const proc = rule.processName?.trim();
  const kws = getAppLimitKeywords(rule);
  const kwStr = kws.join(', ');
  if (proc && kwStr) return `${proc} · ${kwStr}`;
  return proc || kwStr || '';
}

export function matchesAppLimitRule(
  app: ActiveAppInfo,
  rule: {
    id: string;
    processName?: string;
    keyword?: string;
    keywords?: string[];
  }
): boolean {
  const kws = getAppLimitKeywords(rule);
  if (kws.length === 0) {
    return matchesSingleRule(app, {
      id: rule.id,
      processName: rule.processName,
    });
  }
  return kws.some((kw) =>
    matchesSingleRule(app, {
      id: rule.id,
      processName: rule.processName,
      keyword: kw,
    })
  );
}

let store: GlobalAppUsageData = createEmpty();
let initialized = false;
let initPromise: Promise<void> | null = null;
let isDirty = false;
let lastFlushAt = 0;

function compactAppUsage(data: GlobalAppUsageData, now = Date.now()): boolean {
  const cutoffDate = new Date(now);
  cutoffDate.setDate(cutoffDate.getDate() - DAILY_RETENTION_DAYS);
  const cutoffKey = toLocalDateKey(cutoffDate.getTime());

  let changed = false;
  for (const [dateKey, apps] of Object.entries(data.daily)) {
    if (dateKey >= cutoffKey) continue;
    const monthKey = dateKey.slice(0, 7);
    if (!data.monthly[monthKey]) {
      data.monthly[monthKey] = {};
    }
    for (const [proc, ms] of Object.entries(apps)) {
      if (ms < MIN_ARCHIVE_MS) continue;
      data.monthly[monthKey][proc] = (data.monthly[monthKey][proc] ?? 0) + ms;
    }
    delete data.daily[dateKey];
    changed = true;
  }
  if (data.ruleDaily) {
    for (const dateKey of Object.keys(data.ruleDaily)) {
      if (dateKey < cutoffKey) {
        delete data.ruleDaily[dateKey];
        changed = true;
      }
    }
  }
  return changed;
}

function normalizeLoadedLimits(
  rawLimits?: Record<string, Partial<AppLimitRule>>
): Record<string, AppLimitRule> {
  const result: Record<string, AppLimitRule> = {};
  if (!rawLimits || typeof rawLimits !== 'object') return result;
  for (const [oldKey, r] of Object.entries(rawLimits)) {
    if (!r || typeof r !== 'object') continue;
    const proc = r.processName?.trim() || undefined;
    const kws = getAppLimitKeywords(r);
    const lbl = r.label?.trim() || undefined;
    if (!proc && kws.length === 0) continue;
    const id = r.id || buildAppLimitId(proc, kws, lbl) || oldKey;
    result[id] = {
      id,
      label: lbl,
      processName: proc,
      keyword: kws.length === 1 ? kws[0] : undefined,
      keywords: kws.length > 0 ? kws : undefined,
      dailyLimitMinutes: Math.max(1, Number(r.dailyLimitMinutes) || 45),
      enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
    };
  }
  return result;
}

export async function initGlobalAppUsage(): Promise<void> {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      let raw: string | null = null;
      if (isTauriEnv()) {
        raw = await invoke<string | null>('load_app_usage');
      } else {
        raw = localStorage.getItem(STORAGE_KEY);
      }
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GlobalAppUsageData>;
        const pendingDaily = store.daily;
        const pendingRuleDaily = store.ruleDaily ?? {};
        const loadedDaily =
          parsed.daily && typeof parsed.daily === 'object' ? parsed.daily : {};
        const loadedRuleDaily =
          parsed.ruleDaily && typeof parsed.ruleDaily === 'object'
            ? parsed.ruleDaily
            : {};

        for (const [dKey, procs] of Object.entries(pendingDaily)) {
          if (!loadedDaily[dKey]) loadedDaily[dKey] = {};
          for (const [p, ms] of Object.entries(procs)) {
            loadedDaily[dKey][p] = (loadedDaily[dKey][p] ?? 0) + ms;
          }
        }
        for (const [dKey, rulesMap] of Object.entries(pendingRuleDaily)) {
          if (!loadedRuleDaily[dKey]) loadedRuleDaily[dKey] = {};
          for (const [rId, ms] of Object.entries(rulesMap)) {
            loadedRuleDaily[dKey][rId] = (loadedRuleDaily[dKey][rId] ?? 0) + ms;
          }
        }

        store = {
          version: 1,
          daily: loadedDaily,
          ruleDaily: loadedRuleDaily,
          monthly:
            parsed.monthly && typeof parsed.monthly === 'object'
              ? parsed.monthly
              : {},
          limits: normalizeLoadedLimits(parsed.limits),
          limitSessions:
            parsed.limitSessions && typeof parsed.limitSessions === 'object'
              ? parsed.limitSessions
              : {},
        };
      }
      if (compactAppUsage(store)) {
        isDirty = true;
        await flushGlobalAppUsage();
      }
    } catch {
      store = createEmpty();
    } finally {
      initialized = true;
      lastFlushAt = Date.now();
    }
  })();

  return initPromise;
}

export async function flushGlobalAppUsage(): Promise<void> {
  if (!isDirty) return;
  isDirty = false;
  lastFlushAt = Date.now();
  try {
    const serialized = JSON.stringify(store);
    if (isTauriEnv()) {
      await invoke('save_app_usage', { data: serialized });
    } else {
      localStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    isDirty = true;
  }
}

export interface AppLimitExceededEvent {
  rule: AppLimitRule;
  usedMs: number;
  dismissible: boolean;
}

export function acknowledgeAppLimit(
  ruleId: string,
  now = Date.now()
): void {
  const todayKey = toLocalDateKey(now);
  if (!store.limitSessions) store.limitSessions = {};
  store.limitSessions[ruleId] = {
    date: todayKey,
    phase: 'snoozed',
    snoozedUntil: now + 60_000,
  };
  isDirty = true;
  void flushGlobalAppUsage();
}

export function getAppLimitTodayMs(
  rule: AppLimitRule,
  now = Date.now()
): number {
  const kws = getAppLimitKeywords(rule);
  if (kws.length === 0 && rule.processName) {
    return getProcessTodayMs(rule.processName, now);
  }
  const todayKey = toLocalDateKey(now);
  return store.ruleDaily?.[todayKey]?.[rule.id] ?? 0;
}

export function checkAppLimitStatus(
  app: ActiveAppInfo,
  now = Date.now()
): AppLimitExceededEvent | null {
  const todayKey = toLocalDateKey(now);
  if (!store.limitSessions) store.limitSessions = {};

  for (const rule of Object.values(store.limits ?? {})) {
    if (!rule.enabled || rule.dailyLimitMinutes <= 0) continue;
    if (!matchesAppLimitRule(app, rule)) continue;

    const usedMs = getAppLimitTodayMs(rule, now);
    const limitMs = rule.dailyLimitMinutes * 60_000;
    if (usedMs < limitMs) continue;

    const session = store.limitSessions[rule.id];
    if (!session || session.date !== todayKey) {
      store.limitSessions[rule.id] = { date: todayKey, phase: 'first' };
      isDirty = true;
      void flushGlobalAppUsage();
      return { rule, usedMs, dismissible: true };
    }
    if (
      session.phase === 'snoozed' &&
      session.snoozedUntil !== undefined &&
      now >= session.snoozedUntil
    ) {
      store.limitSessions[rule.id] = { date: todayKey, phase: 'persistent' };
      isDirty = true;
      void flushGlobalAppUsage();
      return { rule, usedMs, dismissible: false };
    }
    if (session.phase === 'persistent') {
      return { rule, usedMs, dismissible: false };
    }
  }
  return null;
}

export function recordGlobalAppTick(
  app: ActiveAppInfo,
  deltaMs: number,
  now = Date.now()
): AppLimitExceededEvent | null {
  const proc = app.processName.trim();
  if (!proc || deltaMs <= 0) return null;

  const todayKey = toLocalDateKey(now);
  if (!store.daily[todayKey]) {
    compactAppUsage(store, now);
    store.daily[todayKey] = {};
  }

  store.daily[todayKey][proc] = (store.daily[todayKey][proc] ?? 0) + deltaMs;

  // Track keyword/group-based limit rules separately
  for (const rule of Object.values(store.limits ?? {})) {
    if (!rule.enabled || getAppLimitKeywords(rule).length === 0) continue;
    if (matchesAppLimitRule(app, rule)) {
      if (!store.ruleDaily) store.ruleDaily = {};
      if (!store.ruleDaily[todayKey]) store.ruleDaily[todayKey] = {};
      store.ruleDaily[todayKey][rule.id] =
        (store.ruleDaily[todayKey][rule.id] ?? 0) + deltaMs;
    }
  }

  isDirty = true;

  const exceeded = checkAppLimitStatus(app, now);

  if (now - lastFlushAt >= FLUSH_INTERVAL_MS) {
    void flushGlobalAppUsage();
  }

  return exceeded;
}

export function getAppLimits(): AppLimitRule[] {
  return Object.values(store.limits ?? {}).sort((a, b) =>
    formatAppLimitLabel(a).localeCompare(formatAppLimitLabel(b))
  );
}

export function setAppLimit(
  processName: string | undefined,
  keywordInput: string | undefined,
  dailyLimitMinutes: number,
  label?: string
): void {
  const proc = processName?.trim() || undefined;
  const kws = (keywordInput ?? '')
    .split(/[\n,;]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  const lbl = label?.trim() || undefined;
  if (!proc && kws.length === 0) return;
  const id = buildAppLimitId(proc, kws, lbl);
  if (!store.limits) store.limits = {};
  store.limits[id] = {
    id,
    label: lbl,
    processName: proc,
    keyword: kws.length === 1 ? kws[0] : undefined,
    keywords: kws.length > 0 ? kws : undefined,
    dailyLimitMinutes: Math.max(1, Math.round(dailyLimitMinutes)),
    enabled: true,
  };
  if (store.limitSessions) {
    delete store.limitSessions[id];
  }
  isDirty = true;
  void flushGlobalAppUsage();
}

export function updateAppLimit(
  oldId: string,
  processName: string | undefined,
  keywordInput: string | undefined,
  dailyLimitMinutes: number,
  label?: string
): void {
  const proc = processName?.trim() || undefined;
  const kws = (keywordInput ?? '')
    .split(/[\n,;]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  const lbl = label?.trim() || undefined;
  if (!proc && kws.length === 0) return;
  const newId = buildAppLimitId(proc, kws, lbl);
  if (!store.limits) store.limits = {};
  const prevRule = store.limits[oldId];
  const wasEnabled = prevRule ? prevRule.enabled : true;

  if (newId !== oldId) {
    delete store.limits[oldId];
    if (store.ruleDaily) {
      for (const dayMap of Object.values(store.ruleDaily)) {
        if (dayMap[oldId] !== undefined) {
          dayMap[newId] = (dayMap[newId] ?? 0) + dayMap[oldId];
          delete dayMap[oldId];
        }
      }
    }
    if (store.limitSessions) {
      delete store.limitSessions[oldId];
    }
  }

  store.limits[newId] = {
    id: newId,
    label: lbl,
    processName: proc,
    keyword: kws.length === 1 ? kws[0] : undefined,
    keywords: kws.length > 0 ? kws : undefined,
    dailyLimitMinutes: Math.max(1, Math.round(dailyLimitMinutes)),
    enabled: wasEnabled,
  };
  if (store.limitSessions) {
    delete store.limitSessions[newId];
  }
  isDirty = true;
  void flushGlobalAppUsage();
}

export function toggleAppLimit(ruleId: string): void {
  const rule = store.limits?.[ruleId];
  if (!rule) return;
  rule.enabled = !rule.enabled;
  isDirty = true;
  void flushGlobalAppUsage();
}

export function removeAppLimit(ruleId: string): void {
  if (!store.limits?.[ruleId]) return;
  delete store.limits[ruleId];
  if (store.limitSessions) {
    delete store.limitSessions[ruleId];
  }
  isDirty = true;
  void flushGlobalAppUsage();
}

export function getProcessTodayMs(processName: string, now = Date.now()): number {
  const todayKey = toLocalDateKey(now);
  const dayMap = store.daily[todayKey] ?? {};
  const targetLower = processName.trim().toLowerCase();
  let sum = 0;
  for (const [proc, ms] of Object.entries(dayMap)) {
    if (proc.toLowerCase() === targetLower) {
      sum += ms;
    }
  }
  return sum;
}

export function getTodayGlobalAppUsage(now = Date.now()): {
  breakdown: Record<string, number>;
  totalMs: number;
} {
  const todayKey = toLocalDateKey(now);
  const dayMap = store.daily[todayKey] ?? {};
  let totalMs = 0;
  for (const ms of Object.values(dayMap)) {
    totalMs += ms;
  }
  return {
    breakdown: { ...dayMap },
    totalMs,
  };
}
