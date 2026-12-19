import React, { useState } from 'react';
import {
  Activity,
  CalendarClock,
  Columns3,
  FilePlus,
  Images,
  Plus,
  ShieldCheck,
  Timer,
} from 'lucide-react';

interface AddItemCardProps {
  onCreateNote: () => void;
  onCreateChart: () => void;
  onCreateAlbum: () => void;
  onCreateTracker: () => void;
  onCreateStreak: () => void;
  onCreateBoard: () => void;
  onCreatePomodoro: () => void;
}

export const AddItemCard: React.FC<AddItemCardProps> = ({
  onCreateNote,
  onCreateChart,
  onCreateAlbum,
  onCreateTracker,
  onCreateStreak,
  onCreateBoard,
  onCreatePomodoro,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (expanded) {
    return (
      <div
        className="add-item-card expanded"
        onMouseLeave={() => setExpanded(false)}
      >
        <span className="add-item-label">Что создать?</span>
        <div className="add-item-choices">
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              setExpanded(false);
              onCreateNote();
            }}
          >
            <FilePlus size={15} />
            <span>Заметку</span>
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              setExpanded(false);
              onCreateChart();
            }}
          >
            <Activity size={15} />
            <span>Чарт</span>
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              setExpanded(false);
              onCreateAlbum();
            }}
          >
            <Images size={15} />
            <span>Альбом</span>
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              setExpanded(false);
              onCreateTracker();
            }}
          >
            <CalendarClock size={15} />
            <span>Дату</span>
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              setExpanded(false);
              onCreateStreak();
            }}
          >
            <ShieldCheck size={15} />
            <span>Счётчик</span>
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              setExpanded(false);
              onCreateBoard();
            }}
          >
            <Columns3 size={15} />
            <span>Канбан</span>
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              setExpanded(false);
              onCreatePomodoro();
            }}
          >
            <Timer size={15} />
            <span>Фокус</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      className="add-item-card"
      onClick={() => setExpanded(true)}
      title="Быстро добавить заметку, чарт, альбом, дату, счётчик или канбан"
    >
      <div className="add-item-plus">
        <Plus size={22} strokeWidth={1.8} />
      </div>
      <span>Заметка, чарт, канбан и др.</span>
    </button>
  );
};
