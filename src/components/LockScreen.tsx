import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { EncryptedVault } from '../utils/crypto';
import { ConfirmModal } from './ConfirmModal';

interface LockScreenProps {
  hasVault: boolean;
  isBusy: boolean;
  error: string | null;
  onUnlock: (masterKey: string) => Promise<void>;
  onCreateVault: (masterKey: string) => Promise<void>;
  onRestoreBackup: (vault: EncryptedVault, masterKey: string) => Promise<void>;
  onResetVault: () => Promise<void>;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  hasVault,
  isBusy,
  error,
  onUnlock,
  onCreateVault,
  onRestoreBackup,
  onResetVault,
}) => {
  const [masterKey, setMasterKey] = useState('');
  const [confirmKey, setConfirmKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pendingBackup, setPendingBackup] = useState<EncryptedVault | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const displayedError = localError || error;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!masterKey) {
      setLocalError('Введите мастер-ключ');
      return;
    }

    if (pendingBackup) {
      await onRestoreBackup(pendingBackup, masterKey);
      return;
    }

    if (!hasVault) {
      if (masterKey.length < 4) {
        setLocalError('Мастер-ключ должен содержать минимум 4 символа');
        return;
      }
      if (masterKey !== confirmKey) {
        setLocalError('Ключи не совпадают');
        return;
      }
      await onCreateVault(masterKey);
      return;
    }

    await onUnlock(masterKey);
  };

  const handleBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as EncryptedVault;
        if (parsed.format !== 'personal-space-vault' || !parsed.ciphertext) {
          setLocalError('Выбранный файл не является зашифрованным бэкапом Personal Space');
          return;
        }
        setLocalError(null);
        setPendingBackup(parsed);
        setMasterKey('');
      } catch {
        setLocalError('Не удалось прочитать файл бэкапа');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="lock-screen">
      <div className="lock-card">
        <div className="lock-icon-wrap">
          {pendingBackup ? (
            <KeyRound size={24} strokeWidth={1.75} />
          ) : hasVault ? (
            <Lock size={24} strokeWidth={1.75} />
          ) : (
            <ShieldCheck size={24} strokeWidth={1.75} />
          )}
        </div>

        <h1 className="lock-title">Personal Space</h1>
        <p className="lock-subtitle">
          {pendingBackup
            ? 'Введите мастер-ключ от выбранного бэкапа для расшифровки'
            : hasVault
            ? 'Введите мастер-ключ для расшифровки пространства'
            : 'Придумайте мастер-ключ — все заметки и файлы будут зашифрованы (AES-256-GCM)'}
        </p>

        <form onSubmit={handleSubmit} className="lock-form">
          <div className="lock-input-wrap">
            <input
              type={showKey ? 'text' : 'password'}
              value={masterKey}
              onChange={(e) => {
                setMasterKey(e.target.value);
                setLocalError(null);
              }}
              placeholder={
                pendingBackup
                  ? 'Мастер-ключ бэкапа...'
                  : hasVault
                  ? 'Мастер-ключ...'
                  : 'Новый мастер-ключ...'
              }
              autoFocus
              className="lock-input"
              disabled={isBusy}
            />
            <button
              type="button"
              className="icon-ghost-btn"
              onClick={() => setShowKey((prev) => !prev)}
              title={showKey ? 'Скрыть' : 'Показать'}
            >
              {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {!hasVault && !pendingBackup && (
            <div className="lock-input-wrap">
              <input
                type={showKey ? 'text' : 'password'}
                value={confirmKey}
                onChange={(e) => {
                  setConfirmKey(e.target.value);
                  setLocalError(null);
                }}
                placeholder="Повторите мастер-ключ..."
                className="lock-input"
                disabled={isBusy}
              />
            </div>
          )}

          {displayedError && <div className="lock-error">{displayedError}</div>}

          <button
            type="submit"
            className="primary-btn lock-submit"
            disabled={isBusy}
          >
            <span>
              {isBusy
                ? 'Шифрование...'
                : pendingBackup
                ? 'Расшифровать бэкап'
                : hasVault
                ? 'Разблокировать'
                : 'Создать хранилище'}
            </span>
            <ArrowRight size={16} />
          </button>
        </form>

        <div className="lock-footer-actions">
          {pendingBackup ? (
            <button
              type="button"
              className="lock-link-btn"
              onClick={() => {
                setPendingBackup(null);
                setMasterKey('');
                setLocalError(null);
              }}
            >
              Отмена
            </button>
          ) : (
            <>
              <button
                type="button"
                className="lock-link-btn"
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={13} />
                <span>Загрузить бэкап</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".psvault,.json"
                hidden
                onChange={handleBackupFile}
              />
              {hasVault && (
                <button
                  type="button"
                  className="lock-link-btn danger"
                  onClick={() => setConfirmReset(true)}
                >
                  <RotateCcw size={13} />
                  <span>Сбросить</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {confirmReset && (
        <ConfirmModal
          title="Сбросить зашифрованное хранилище?"
          message="Все текущие зашифрованные данные будут удалены, и вы сможете задать новый мастер-ключ."
          confirmLabel="Сбросить"
          onConfirm={async () => {
            setConfirmReset(false);
            setMasterKey('');
            setConfirmKey('');
            setLocalError(null);
            await onResetVault();
          }}
          onCancel={() => setConfirmReset(false)}
        />
      )}
    </div>
  );
};
