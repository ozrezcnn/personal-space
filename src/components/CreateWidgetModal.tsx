import React from 'react';
import {
  Activity,
  AlarmClockCheck,
  BellRing,
  CalendarClock,
  Columns3,
  Droplets,
  Eye,
  FilePlus,
  Hourglass,
  Images,
  ShieldCheck,
  Timer,
  X,
} from 'lucide-react';

interface CreateWidgetModalProps {
  onClose: () => void;
  onCreateNote: () => void;
  onCreateChart: () => void;
  onCreateAlbum: () => void;
  onCreateTracker: () => void;
  onCreateStreak: () => void;
  onCreateBoard: () => void;
  onCreatePomodoro: () => void;
  onCreateDeadline: () => void;
  onCreateActivity: () => void;
  onCreateTimer: () => void;
  onCreateReminder: () => void;
  onCreateCounter: () => void;
}

export const CreateWidgetModal: React.FC<CreateWidgetModalProps> = ({
  onClose,
  onCreateNote,
  onCreateChart,
  onCreateAlbum,
  onCreateTracker,
  onCreateStreak,
  onCreateBoard,
  onCreatePomodoro,
  onCreateDeadline,
  onCreateActivity,
  onCreateTimer,
  onCreateReminder,
  onCreateCounter,
}) => {
  const widgets = [
    {
      id: 'note',
      label: 'Заметка',
      desc: 'Текст, списки, блоки',
      color: '#34d399',
      icon: <FilePlus size={18} />,
      onClick: onCreateNote,
    },
    {
      id: 'chart',
      label: 'Чарт',
      desc: 'График и метрики',
      color: '#60a5fa',
      icon: <Activity size={18} />,
      onClick: onCreateChart,
    },
    {
      id: 'album',
      label: 'Альбом',
      desc: 'Фото и подписи',
      color: '#f472b6',
      icon: <Images size={18} />,
      onClick: onCreateAlbum,
    },
    {
      id: 'tracker',
      label: 'Дата',
      desc: 'Отметки событий',
      color: '#fbbf24',
      icon: <CalendarClock size={18} />,
      onClick: onCreateTracker,
    },
    {
      id: 'streak',
      label: 'Счётчик',
      desc: 'Дни без срывов',
      color: '#a78bfa',
      icon: <ShieldCheck size={18} />,
      onClick: onCreateStreak,
    },
    {
      id: 'board',
      label: 'Канбан',
      desc: 'Колонки и задачи',
      color: '#38bdf8',
      icon: <Columns3 size={18} />,
      onClick: onCreateBoard,
    },
    {
      id: 'pomodoro',
      label: 'Фокус',
      desc: 'Pomodoro-таймер',
      color: '#34d399',
      icon: <Timer size={18} />,
      onClick: onCreatePomodoro,
    },
    {
      id: 'deadline',
      label: 'Дедлайн',
      desc: 'Отсчёт до даты',
      color: '#60a5fa',
      icon: <AlarmClockCheck size={18} />,
      onClick: onCreateDeadline,
    },
    {
      id: 'activity',
      label: 'Активность',
      desc: 'Трекинг приложений',
      color: '#f87171',
      icon: <Eye size={18} />,
      onClick: onCreateActivity,
    },
    {
      id: 'timer',
      label: 'Таймер',
      desc: 'Секундомер и отсчёт',
      color: '#38bdf8',
      icon: <Hourglass size={18} />,
      onClick: onCreateTimer,
    },
    {
      id: 'reminder',
      label: 'Напоминание',
      desc: 'Вода, осанка, перерыв',
      color: '#22d3ee',
      icon: <BellRing size={18} />,
      onClick: onCreateReminder,
    },
    {
      id: 'counter',
      label: 'Счётчик дня',
      desc: 'Вода +200мл, кофе +1',
      color: '#38bdf8',
      icon: <Droplets size={18} />,
      onClick: onCreateCounter,
    },
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card widget-picker-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>Создать виджет</h2>
          <button type="button" className="icon-ghost-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="widget-picker-grid">
          {widgets.map((w) => (
            <button
              key={w.id}
              type="button"
              className="widget-picker-item"
              onClick={() => {
                onClose();
                w.onClick();
              }}
            >
              <span
                className="widget-picker-icon"
                style={{
                  color: w.color,
                  background: `${w.color}18`,
                  borderColor: `${w.color}33`,
                }}
              >
                {w.icon}
              </span>
              <span className="widget-picker-text">
                <strong>{w.label}</strong>
                <span>{w.desc}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
