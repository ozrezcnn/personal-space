import React from 'react';
import { Plus } from 'lucide-react';

interface AddItemCardProps {
  onOpenPicker: () => void;
}

export const AddItemCard: React.FC<AddItemCardProps> = ({ onOpenPicker }) => {
  return (
    <button
      type="button"
      className="add-item-card"
      onClick={onOpenPicker}
      title="Создать виджет"
    >
      <div className="add-item-plus">
        <Plus size={22} strokeWidth={1.8} />
      </div>
      <span>Добавить виджет</span>
    </button>
  );
};
