import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  title,
  message,
  confirmLabel = 'Удалить',
  onConfirm,
  onCancel,
}) => {
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        className="modal-card confirm-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="confirm-title-row">
            <span className="confirm-icon">
              <AlertTriangle size={18} />
            </span>
            <h2>{title}</h2>
          </div>
          <button type="button" className="icon-ghost-btn" onClick={onCancel}>
            <X size={18} />
          </button>
        </div>

        <p className="confirm-message">{message}</p>

        <div className="modal-actions">
          <button type="button" className="ghost-btn" onClick={onCancel}>
            Отмена
          </button>
          <button type="button" className="danger-btn" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
