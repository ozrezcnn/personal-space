import React, { useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Download, ShieldCheck, Upload, X } from 'lucide-react';
import type { SpaceNode } from '../types';
import {
  decryptVault,
  fromBase64,
  isTauriEnv,
  type EncryptedVault,
} from '../utils/crypto';
import { saveRawBlob } from '../utils/blobStore';

interface BackupModalProps {
  onExportEncrypted: () => Promise<EncryptedVault | null>;
  onImportDecrypted: (
    nodes: Record<string, SpaceNode>,
    backupKey: CryptoKey
  ) => Promise<void>;
  onClose: () => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  onExportEncrypted,
  onImportDecrypted,
  onClose,
}) => {
  const [pendingVault, setPendingVault] = useState<EncryptedVault | null>(null);
  const [fileName, setFileName] = useState('');
  const [backupKey, setBackupKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleExport = async () => {
    setError(null);
    setStatus(null);
    setIsBusy(true);
    try {
      const vault = await onExportEncrypted();
      if (!vault) {
        setError('Не удалось подготовить зашифрованный бэкап');
        return;
      }
      const serialized = JSON.stringify(vault);
      const dateStr = new Date().toISOString().slice(0, 10);
      const defaultName = `personal-space-backup-${dateStr}.psvault`;

      if (isTauriEnv()) {
        const savedPath = await invoke<string | null>('save_backup_as', {
          defaultName,
          data: serialized,
        });
        if (savedPath) {
          setStatus(`Бэкап сохранён: ${savedPath}`);
        }
        return;
      }

      const blob = new Blob([serialized], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = defaultName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatus('Зашифрованный бэкап (.psvault) выгружен.');
    } catch {
      setError('Ошибка при сохранении бэкапа');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSelectFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setStatus(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as EncryptedVault;
        if (parsed.format !== 'personal-space-vault' || !parsed.ciphertext) {
          setError('Файл не является зашифрованным бэкапом Personal Space');
          return;
        }
        setPendingVault(parsed);
        setFileName(file.name);
        setBackupKey('');
      } catch {
        setError('Не удалось прочитать файл бэкапа');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingVault || !backupKey) return;
    setError(null);
    setIsBusy(true);
    try {
      const decrypted = await decryptVault(backupKey, pendingVault);
      if (pendingVault.blobs) {
        for (const [id, b64] of Object.entries(pendingVault.blobs)) {
          await saveRawBlob(id, fromBase64(b64));
        }
      }
      await onImportDecrypted(decrypted.nodes, decrypted.key);
      setPendingVault(null);
      setBackupKey('');
      setStatus('Бэкап успешно расшифрован и восстановлен.');
    } catch {
      setError('Неверный мастер-ключ для этого бэкапа');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="confirm-title-row">
            <span className="backup-icon-badge">
              <ShieldCheck size={17} />
            </span>
            <h2>Зашифрованный бэкап</h2>
          </div>
          <button type="button" className="icon-ghost-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-form">
          <p className="backup-desc">
            Бэкап сохраняется в формате <code>.psvault</code> и полностью
            зашифрован (<strong>AES-256-GCM</strong>), включая все фотографии.
          </p>

          <div className="backup-actions-grid">
            <button
              type="button"
              className="primary-btn backup-btn"
              onClick={handleExport}
              disabled={isBusy}
            >
              <Download size={16} />
              <span>Сохранить как...</span>
            </button>

            <button
              type="button"
              className="ghost-btn backup-btn"
              onClick={() => fileRef.current?.click()}
              disabled={isBusy}
            >
              <Upload size={16} />
              <span>Загрузить бэкап</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".psvault,.json"
              hidden
              onChange={handleSelectFile}
            />
          </div>

          {pendingVault && (
            <form onSubmit={handleRestore} className="backup-restore-box">
              <span className="backup-file-name">Файл: {fileName}</span>
              <input
                type="password"
                className="text-input"
                value={backupKey}
                onChange={(e) => setBackupKey(e.target.value)}
                placeholder="Мастер-ключ от этого бэкапа..."
                autoFocus
                required
              />
              <div className="modal-actions">
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => {
                    setPendingVault(null);
                    setBackupKey('');
                  }}
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="primary-btn"
                  disabled={isBusy || !backupKey}
                >
                  {isBusy ? 'Расшифровка...' : 'Восстановить'}
                </button>
              </div>
            </form>
          )}

          {error && <div className="lock-error">{error}</div>}
          {status && <div className="backup-success">{status}</div>}
        </div>
      </div>
    </div>
  );
};
