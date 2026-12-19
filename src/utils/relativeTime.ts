import { pluralWithCount } from './plural';

/**
 * Formats a timestamp relative to `now` in natural Russian,
 * e.g. "только что", "15 минут назад", "2 часа назад", "1 день назад", "через 3 дня".
 */
export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diffMs = now - timestamp;
  const isFuture = diffMs < 0;
  const absSec = Math.floor(Math.abs(diffMs) / 1000);

  if (absSec < 60) {
    return isFuture ? 'через минуту' : 'только что';
  }

  const absMin = Math.floor(absSec / 60);
  if (absMin < 60) {
    const label = pluralWithCount(absMin, ['минуту', 'минуты', 'минут']);
    return isFuture ? `через ${label}` : `${label} назад`;
  }

  const absHours = Math.floor(absMin / 60);
  if (absHours < 24) {
    const label = pluralWithCount(absHours, ['час', 'часа', 'часов']);
    return isFuture ? `через ${label}` : `${label} назад`;
  }

  const absDays = Math.floor(absHours / 24);
  if (absDays < 30) {
    const label = pluralWithCount(absDays, ['день', 'дня', 'дней']);
    return isFuture ? `через ${label}` : `${label} назад`;
  }

  const absMonths = Math.floor(absDays / 30);
  if (absMonths < 12) {
    const label = pluralWithCount(absMonths, ['месяц', 'месяца', 'месяцев']);
    return isFuture ? `через ${label}` : `${label} назад`;
  }

  const absYears = Math.floor(absDays / 365);
  const label = pluralWithCount(absYears, ['год', 'года', 'лет']);
  return isFuture ? `через ${label}` : `${label} назад`;
}

/**
 * Formats a timestamp as readable date and time in Russian,
 * e.g. "Сегодня, 09:12", "Вчера, 18:30", or "19 дек 2026, 09:12".
 */
export function formatTrackerDateTime(timestamp: number, now = Date.now()): string {
  const target = new Date(timestamp);
  const current = new Date(now);

  const timeStr = target.toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayDiff = Math.round(
    (startOfDay(current) - startOfDay(target)) / (24 * 60 * 60 * 1000)
  );

  if (dayDiff === 0) return `Сегодня, ${timeStr}`;
  if (dayDiff === 1) return `Вчера, ${timeStr}`;
  if (dayDiff === -1) return `Завтра, ${timeStr}`;

  const dateStr = target.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: target.getFullYear() === current.getFullYear() ? undefined : 'numeric',
  });

  return `${dateStr}, ${timeStr}`;
}

/**
 * Formats duration between two timestamps (newer - older), e.g. "3 дня" or "5 часов".
 */
export function formatIntervalBetween(newerTs: number, olderTs: number): string {
  const diffHours = Math.max(
    1,
    Math.round(Math.abs(newerTs - olderTs) / (60 * 60 * 1000))
  );
  if (diffHours < 24) {
    return pluralWithCount(diffHours, ['час', 'часа', 'часов']);
  }
  const diffDays = Math.round(diffHours / 24);
  return pluralWithCount(diffDays, ['день', 'дня', 'дней']);
}

/**
 * Converts epoch ms to local `YYYY-MM-DDTHH:mm` for `<input type="datetime-local">`.
 */
export function toDateTimeLocalValue(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

/**
 * Formats elapsed time between `startTs` and `endTs` as compound Russian duration,
 * e.g. "1 день 8 часов", "1 месяц 5 дней 3 часа", "14 часов 20 минут".
 */
export function formatElapsedCompound(
  startTs: number,
  endTs = Date.now()
): string {
  const diffMs = endTs - startTs;
  if (diffMs < 60_000) {
    return diffMs < 0 ? 'ещё не начато' : 'меньше минуты';
  }

  const start = new Date(startTs);
  const end = new Date(endTs);

  let years = end.getFullYear() - start.getFullYear();
  let months = end.getMonth() - start.getMonth();
  let days = end.getDate() - start.getDate();
  let hours = end.getHours() - start.getHours();
  let minutes = end.getMinutes() - start.getMinutes();

  if (minutes < 0) {
    minutes += 60;
    hours -= 1;
  }
  if (hours < 0) {
    hours += 24;
    days -= 1;
  }
  if (days < 0) {
    const prevMonthDays = new Date(end.getFullYear(), end.getMonth(), 0).getDate();
    days += prevMonthDays;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  const parts: string[] = [];
  if (years > 0) parts.push(pluralWithCount(years, ['год', 'года', 'лет']));
  if (months > 0) parts.push(pluralWithCount(months, ['месяц', 'месяца', 'месяцев']));
  if (days > 0) parts.push(pluralWithCount(days, ['день', 'дня', 'дней']));
  if (hours > 0 && parts.length < 3) {
    parts.push(pluralWithCount(hours, ['час', 'часа', 'часов']));
  }
  if (minutes > 0 && years === 0 && months === 0 && days === 0) {
    parts.push(pluralWithCount(minutes, ['минута', 'минуты', 'минут']));
  }

  return parts.slice(0, 3).join(' ') || 'меньше минуты';
}

/**
 * Formats milliseconds as `MM:SS` (or `H:MM:SS` if >= 1 hour).
 */
export function formatTimerClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Formats total accumulated work milliseconds in concise Russian,
 * e.g. "0 мин", "42 мин", "2 ч 15 мин".
 */
export function formatTotalWorkCompact(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) {
    return `${minutes} мин`;
  }
  if (minutes === 0) {
    return `${hours} ч`;
  }
  return `${hours} ч ${minutes} мин`;
}

/**
 * Returns local `YYYY-MM-DD` key for grouping sessions by calendar day.
 */
export function toLocalDateKey(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Formats a `YYYY-MM-DD` key into a readable Russian label ("Сегодня, 19 дек", "Вчера, 18 дек", or "15 дек 2026").
 */
export function formatDayKeyLabel(dateKey: string, now = Date.now()): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const target = new Date(y, m - 1, d);
  const current = new Date(now);
  const startOfDay = (dt: Date) =>
    new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  const diffDays = Math.round(
    (startOfDay(current) - startOfDay(target)) / (24 * 60 * 60 * 1000)
  );
  const shortDate = target.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: target.getFullYear() === current.getFullYear() ? undefined : 'numeric',
  });
  if (diffDays === 0) return `Сегодня, ${shortDate}`;
  if (diffDays === 1) return `Вчера, ${shortDate}`;
  return shortDate;
}

/**
 * Formats a `YYYY-MM` key into a readable Russian month label ("Декабрь 2026").
 */
export function formatMonthKeyLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const target = new Date(y, m - 1, 1);
  const label = target.toLocaleDateString('ru-RU', {
    month: 'long',
    year: 'numeric',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}
