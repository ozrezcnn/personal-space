import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import type { ChartEntry, ChartNode } from '../types';
import { ConfirmModal } from './ConfirmModal';

interface ChartEditorProps {
  chart: ChartNode;
  onUpdate: (
    id: string,
    patch: Partial<Pick<ChartNode, 'title' | 'unit' | 'goal' | 'entries'>>
  ) => void;
  onDelete: (id: string) => void;
  onBack: () => void;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

export const ChartEditor: React.FC<ChartEditorProps> = ({
  chart,
  onUpdate,
  onDelete,
  onBack,
}) => {
  const [date, setDate] = useState(todayIso());
  const [valueInput, setValueInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [confirmEntryId, setConfirmEntryId] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<{
    id: string;
    date: string;
    value: string;
    note: string;
  } | null>(null);

  const sortedAsc = useMemo(
    () => [...chart.entries].sort((a, b) => a.date.localeCompare(b.date)),
    [chart.entries]
  );

  const sortedDesc = useMemo(() => [...sortedAsc].reverse(), [sortedAsc]);

  const latest = sortedAsc[sortedAsc.length - 1];
  const first = sortedAsc[0];
  const prev = sortedAsc.length > 1 ? sortedAsc[sortedAsc.length - 2] : undefined;

  const totalDelta =
    latest && first && sortedAsc.length > 1 ? latest.value - first.value : null;
  const lastDelta = latest && prev ? latest.value - prev.value : null;
  const toGoal =
    latest && chart.goal !== undefined ? chart.goal - latest.value : null;

  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(valueInput.replace(',', '.'));
    if (!date || Number.isNaN(num)) return;

    const newEntry: ChartEntry = {
      id: `pt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      date,
      value: Number(num.toFixed(2)),
      note: noteInput.trim() || undefined,
    };

    onUpdate(chart.id, {
      entries: [...chart.entries, newEntry],
    });
    setValueInput('');
    setNoteInput('');
  };

  const handleRemoveEntry = (entryId: string) => {
    onUpdate(chart.id, {
      entries: chart.entries.filter((e) => e.id !== entryId),
    });
  };

  const handleSaveEditedEntry = () => {
    if (!editingEntry) return;
    const num = Number(editingEntry.value.replace(',', '.'));
    if (!editingEntry.date || Number.isNaN(num)) return;
    onUpdate(chart.id, {
      entries: chart.entries.map((e) =>
        e.id === editingEntry.id
          ? {
              ...e,
              date: editingEntry.date,
              value: Number(num.toFixed(2)),
              note: editingEntry.note.trim() || undefined,
            }
          : e
      ),
    });
    setEditingEntry(null);
  };

  const color = chart.accentColor || '#34d399';

  const renderMainChart = () => {
    if (sortedAsc.length === 0) {
      return (
        <div className="chart-empty-canvas">
          Добавьте первую точку ниже, чтобы построить график прогресса.
        </div>
      );
    }

    const w = 720;
    const h = 250;
    const padLeft = 48;
    const padRight = 22;
    const padTop = 22;
    const padBottom = 34;

    const allVals = sortedAsc.map((e) => e.value);
    if (chart.goal !== undefined) allVals.push(chart.goal);
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const margin = (rawMax - rawMin) * 0.15 || 2;
    const min = rawMin - margin;
    const max = rawMax + margin;
    const range = max - min || 1;

    const coords = sortedAsc.map((entry, idx) => {
      const x =
        sortedAsc.length === 1
          ? (w + padLeft - padRight) / 2
          : padLeft + (idx / (sortedAsc.length - 1)) * (w - padLeft - padRight);
      const y =
        h - padBottom - ((entry.value - min) / range) * (h - padTop - padBottom);
      return { x, y, entry };
    });

    const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPoints =
      coords.length > 1
        ? `${coords[0].x.toFixed(1)},${h - padBottom} ${polylinePoints} ${coords[
            coords.length - 1
          ].x.toFixed(1)},${h - padBottom}`
        : '';

    const goalY =
      chart.goal !== undefined
        ? h - padBottom - ((chart.goal - min) / range) * (h - padTop - padBottom)
        : null;

    const yTicks = [0, 0.5, 1].map((t) => {
      const val = min + t * range;
      const y = h - padBottom - t * (h - padTop - padBottom);
      return { val, y };
    });

    const hovered = hoveredIdx !== null ? coords[hoveredIdx] : null;

    return (
      <div className="chart-svg-wrap">
        <svg viewBox={`0 0 ${w} ${h}`} className="chart-main-svg">
          <defs>
            <linearGradient id={`main-grad-${chart.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>

          {yTicks.map((tick, i) => (
            <g key={i}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={w - padRight}
                y2={tick.y}
                stroke="var(--border)"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                className="chart-axis-text"
              >
                {tick.val.toFixed(1)}
              </text>
            </g>
          ))}

          {goalY !== null && (
            <g>
              <line
                x1={padLeft}
                y1={goalY}
                x2={w - padRight}
                y2={goalY}
                stroke="#fbbf24"
                strokeWidth="1.5"
                strokeDasharray="5 4"
              />
              <text
                x={w - padRight}
                y={goalY - 6}
                textAnchor="end"
                className="chart-goal-text"
              >
                Цель: {chart.goal} {chart.unit}
              </text>
            </g>
          )}

          {areaPoints && (
            <polygon points={areaPoints} fill={`url(#main-grad-${chart.id})`} />
          )}

          {coords.length > 1 && (
            <polyline
              points={polylinePoints}
              fill="none"
              stroke={color}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((c, idx) => (
            <g
              key={c.entry.id}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              style={{ cursor: 'pointer' }}
            >
              <circle cx={c.x} cy={c.y} r="12" fill="transparent" />
              <circle
                cx={c.x}
                cy={c.y}
                r={hoveredIdx === idx ? 6 : 4}
                fill={color}
                stroke="var(--surface)"
                strokeWidth="2"
              />
              {(idx === 0 ||
                idx === coords.length - 1 ||
                coords.length <= 6 ||
                hoveredIdx === idx) && (
                <text
                  x={c.x}
                  y={h - 10}
                  textAnchor="middle"
                  className="chart-axis-text"
                >
                  {c.entry.date.slice(5)}
                </text>
              )}
            </g>
          ))}
        </svg>

        {hovered && (
          <div className="chart-hover-pill">
            <strong>
              {hovered.entry.value} {chart.unit}
            </strong>
            <span>{hovered.entry.date}</span>
            {hovered.entry.note && <span>· {hovered.entry.note}</span>}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="chart-editor-container">
      <div className="editor-toolbar">
        <button type="button" className="ghost-btn" onClick={onBack}>
          <ArrowLeft size={16} />
          <span>Назад к плиткам</span>
        </button>

        <button
          type="button"
          className="ghost-btn danger"
          onClick={() => onDelete(chart.id)}
        >
          <Trash2 size={15} />
          <span>Удалить чарт</span>
        </button>
      </div>

      <div className="chart-sheet">
        <div className="chart-header-inputs">
          <input
            type="text"
            className="editor-title-input"
            value={chart.title}
            onChange={(e) => onUpdate(chart.id, { title: e.target.value })}
            placeholder="Название чарта..."
          />

          <div className="chart-meta-inputs">
            <label className="inline-meta-field">
              <span>Ед. изм.</span>
              <input
                type="text"
                value={chart.unit}
                onChange={(e) => onUpdate(chart.id, { unit: e.target.value })}
                placeholder="кг"
              />
            </label>

            <label className="inline-meta-field">
              <Target size={13} />
              <span>Цель</span>
              <input
                type="number"
                step="any"
                value={chart.goal ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdate(chart.id, {
                    goal: val === '' ? undefined : Number(val),
                  });
                }}
                placeholder="—"
              />
            </label>
          </div>
        </div>

        <div className="chart-stats-row">
          <div className="stat-box">
            <span className="stat-label">Текущее</span>
            <strong className="stat-value">
              {latest ? `${latest.value} ${chart.unit}` : '—'}
            </strong>
          </div>
          <div className="stat-box">
            <span className="stat-label">С начала</span>
            <strong className="stat-value">
              {totalDelta !== null
                ? `${totalDelta > 0 ? '+' : ''}${totalDelta.toFixed(1)} ${chart.unit}`
                : '—'}
            </strong>
          </div>
          <div className="stat-box">
            <span className="stat-label">Последний шаг</span>
            <strong className="stat-value">
              {lastDelta !== null
                ? `${lastDelta > 0 ? '+' : ''}${lastDelta.toFixed(1)} ${chart.unit}`
                : '—'}
            </strong>
          </div>
          <div className="stat-box">
            <span className="stat-label">До цели</span>
            <strong className="stat-value">
              {toGoal !== null
                ? `${toGoal > 0 ? '+' : ''}${toGoal.toFixed(1)} ${chart.unit}`
                : '—'}
            </strong>
          </div>
        </div>

        {renderMainChart()}

        <form onSubmit={handleAddEntry} className="chart-add-form">
          <input
            type="date"
            className="text-input"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
          <input
            type="number"
            step="any"
            className="text-input"
            value={valueInput}
            onChange={(e) => setValueInput(e.target.value)}
            placeholder={`Значение (${chart.unit || 'ед.'})`}
            required
          />
          <input
            type="text"
            className="text-input"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Комментарий (необязательно)"
          />
          <button type="submit" className="primary-btn">
            <Plus size={16} />
            <span>Добавить</span>
          </button>
        </form>

        {sortedDesc.length > 0 && (
          <div className="chart-entries-list">
            {sortedDesc.map((entry) => {
              const isEditing = editingEntry?.id === entry.id;
              if (isEditing && editingEntry) {
                return (
                  <div key={entry.id} className="chart-entry-row editing">
                    <input
                      type="date"
                      className="text-input entry-edit-input"
                      value={editingEntry.date}
                      onChange={(e) =>
                        setEditingEntry({ ...editingEntry, date: e.target.value })
                      }
                    />
                    <input
                      type="number"
                      step="any"
                      className="text-input entry-edit-input"
                      value={editingEntry.value}
                      onChange={(e) =>
                        setEditingEntry({ ...editingEntry, value: e.target.value })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveEditedEntry();
                        if (e.key === 'Escape') setEditingEntry(null);
                      }}
                    />
                    <input
                      type="text"
                      className="text-input entry-edit-input"
                      value={editingEntry.note}
                      onChange={(e) =>
                        setEditingEntry({ ...editingEntry, note: e.target.value })
                      }
                      placeholder="Комментарий..."
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveEditedEntry();
                        if (e.key === 'Escape') setEditingEntry(null);
                      }}
                    />
                    <div className="entry-actions">
                      <button
                        type="button"
                        className="icon-ghost-btn"
                        title="Сохранить"
                        onClick={handleSaveEditedEntry}
                      >
                        <Check size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-ghost-btn"
                        title="Отмена"
                        onClick={() => setEditingEntry(null)}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div key={entry.id} className="chart-entry-row">
                  <span className="entry-date">{entry.date}</span>
                  <strong className="entry-val">
                    {entry.value} {chart.unit}
                  </strong>
                  <span className="entry-note">{entry.note || ''}</span>
                  <div className="entry-actions">
                    <button
                      type="button"
                      className="icon-ghost-btn"
                      title="Редактировать запись"
                      onClick={() =>
                        setEditingEntry({
                          id: entry.id,
                          date: entry.date,
                          value: String(entry.value),
                          note: entry.note || '',
                        })
                      }
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-ghost-btn"
                      title="Удалить запись"
                      onClick={() => setConfirmEntryId(entry.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {confirmEntryId && (
        <ConfirmModal
          title="Удалить запись?"
          message="Выбранное значение будет удалено из графика."
          onConfirm={() => {
            handleRemoveEntry(confirmEntryId);
            setConfirmEntryId(null);
          }}
          onCancel={() => setConfirmEntryId(null)}
        />
      )}
    </div>
  );
};
