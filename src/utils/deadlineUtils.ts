import type { DeadlineRepeat } from '../types';
import { pluralWithCount } from './plural';

export function formatRepeatLabel(
  repeat: DeadlineRepeat,
  customDays?: number
): string {
  switch (repeat) {
    case 'weekly':
      return 'Раз в неделю';
    case 'monthly':
      return 'Раз в месяц';
    case 'yearly':
      return 'Раз в год';
    case 'custom_days':
      return `Каждые ${pluralWithCount(Math.max(1, customDays || 1), [
        'день',
        'дня',
        'дней',
      ])}`;
    default:
      return 'Разовое';
  }
}

/**
 * Advances `dueAt` to the next cycle according to `repeat`.
 * If `dueAt` is in the past, advances from `dueAt` until it is in the future
 * (or at least 1 cycle ahead of `dueAt` if already in the future).
 */
export function advanceDueDate(
  dueAt: number,
  repeat: DeadlineRepeat,
  customDays = 30,
  now = Date.now()
): number {
  const stepOnce = (ts: number): number => {
    const d = new Date(ts);
    if (repeat === 'weekly') {
      d.setDate(d.getDate() + 7);
      return d.getTime();
    }
    if (repeat === 'monthly') {
      const targetDay = d.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + 1);
      const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(targetDay, maxDay));
      return d.getTime();
    }
    if (repeat === 'yearly') {
      d.setFullYear(d.getFullYear() + 1);
      return d.getTime();
    }
    const days = Math.max(1, customDays);
    d.setDate(d.getDate() + days);
    return d.getTime();
  };

  let next = stepOnce(dueAt);
  let guard = 0;
  while (next <= now && guard < 120) {
    next = stepOnce(next);
    guard += 1;
  }
  return next;
}
