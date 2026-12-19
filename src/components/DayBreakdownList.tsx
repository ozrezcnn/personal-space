import React from 'react';
import { formatTimerClock } from '../utils/relativeTime';

interface DayBreakdownListProps {
  breakdown?: Record<string, number>;
  totalMs: number;
  accentColor: string;
  title?: string;
}

export const DayBreakdownList: React.FC<DayBreakdownListProps> = ({
  breakdown,
  totalMs,
  accentColor,
  title,
}) => {
  if (!breakdown) return null;

  const entries = Object.entries(breakdown)
    .filter(([, ms]) => ms >= 1000)
    .sort((a, b) => b[1] - a[1]);

  if (entries.length === 0) return null;

  const breakdownSum = entries.reduce((sum, [, ms]) => sum + ms, 0);
  const denominator = Math.max(totalMs, breakdownSum, 1);

  return (
    <div className="breakdown-list">
      {title && <div className="breakdown-title">{title}</div>}
      {entries.map(([label, ms]) => {
        const rawPct = (ms / denominator) * 100;
        const pctLabel = rawPct > 0 && rawPct < 1 ? '<1%' : `${Math.round(rawPct)}%`;
        const barWidth = Math.max(3, Math.min(100, Math.round(rawPct)));

        return (
          <div key={label} className="breakdown-item">
            <div className="breakdown-row">
              <span className="breakdown-label" title={label}>
                {label}
              </span>
              <span className="breakdown-stats">
                <strong className="breakdown-time">{formatTimerClock(ms)}</strong>
                <span className="breakdown-pct" style={{ color: accentColor }}>
                  {pctLabel}
                </span>
              </span>
            </div>
            <div className="breakdown-bar">
              <div
                className="breakdown-bar-fill"
                style={{ width: `${barWidth}%`, backgroundColor: accentColor }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
