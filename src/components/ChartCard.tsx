import React from 'react';
import { Home, Pin, Trash2, TrendingDown, TrendingUp, Activity } from 'lucide-react';
import type { ChartNode } from '../types';

interface ChartCardProps {
  chart: ChartNode;
  pathLabel?: string;
  isDragging?: boolean;
  isDragOver?: boolean;
  onOpen: (id: string) => void;
  onTogglePin: (id: string) => void;
  onTogglePinToHome?: (id: string) => void;
  onDelete: (id: string) => void;
  onDragStart?: (e: React.DragEvent, id: string) => void;
  onDragOver?: (e: React.DragEvent, id: string) => void;
  onDrop?: (e: React.DragEvent, id: string) => void;
  onDragEnd?: () => void;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  chart,
  pathLabel,
  isDragging,
  isDragOver,
  onOpen,
  onTogglePin,
  onTogglePinToHome,
  onDelete,
}) => {
  const sorted = [...chart.entries].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const first = sorted[0];
  const delta = latest && first && sorted.length > 1 ? latest.value - first.value : 0;
  const color = chart.accentColor || 'var(--accent)';

  const renderSparkline = () => {
    if (sorted.length < 2) {
      return (
        <div className="chart-spark-empty">
          Добавьте минимум 2 значения для графика
        </div>
      );
    }

    const w = 260;
    const h = 64;
    const pad = 6;
    const values = sorted.map((e) => e.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const points = sorted.map((entry, idx) => {
      const x = pad + (idx / (sorted.length - 1)) * (w - pad * 2);
      const y = h - pad - ((entry.value - min) / range) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const areaPoints = `${pad},${h} ${points.join(' ')} ${w - pad},${h}`;

    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="chart-sparkline" preserveAspectRatio="none">
        <defs>
          <linearGradient id={`grad-${chart.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={areaPoints} fill={`url(#grad-${chart.id})`} />
        <polyline
          points={points.join(' ')}
          fill="none"
          stroke={color}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  };

  return (
    <div
      className={`chart-card ${isDragging ? 'is-dragging' : ''} ${
        isDragOver ? 'is-drag-over' : ''
      }`}
      onClick={() => onOpen(chart.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(chart.id);
        }
      }}
    >
      {pathLabel && <div className="note-card-category">{pathLabel}</div>}

      <div className="note-card-header">
        <div className="note-card-icon" style={{ color }}>
          <Activity size={16} strokeWidth={1.9} />
        </div>
        <h3 className="note-card-title">{chart.title}</h3>

        <div className="note-card-actions" onClick={(e) => e.stopPropagation()}>
          {chart.parentId !== null && onTogglePinToHome && (
            <button
              type="button"
              className={`note-action-btn ${chart.pinnedToHome ? 'pinned' : ''}`}
              title={
                chart.pinnedToHome
                  ? 'Убрать с главного экрана'
                  : 'Закрепить на главном экране'
              }
              onClick={() => onTogglePinToHome(chart.id)}
            >
              <Home size={13} />
            </button>
          )}
          <button
            type="button"
            className={`note-action-btn ${chart.pinned ? 'pinned' : ''}`}
            title={chart.pinned ? 'Открепить' : 'Закрепить'}
            onClick={() => onTogglePin(chart.id)}
          >
            <Pin size={13} />
          </button>
          <button
            type="button"
            className="note-action-btn danger"
            title="Удалить чарт"
            onClick={() => onDelete(chart.id)}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <div className="chart-card-metrics">
        <div className="chart-card-value">
          {latest ? (
            <>
              <span>{latest.value}</span>
              <small>{chart.unit}</small>
            </>
          ) : (
            <span className="chart-no-data">Нет данных</span>
          )}
        </div>

        {sorted.length > 1 && (
          <div className={`chart-delta ${delta <= 0 ? 'down' : 'up'}`}>
            {delta <= 0 ? <TrendingDown size={13} /> : <TrendingUp size={13} />}
            <span>
              {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)} {chart.unit}
            </span>
          </div>
        )}
      </div>

      <div className="chart-spark-wrap">{renderSparkline()}</div>

      <div className="note-card-footer">
        <span>
          {sorted.length} записей
          {chart.goal !== undefined ? ` · Цель: ${chart.goal} ${chart.unit}` : ''}
        </span>
      </div>
    </div>
  );
};
