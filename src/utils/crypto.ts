import { invoke } from '@tauri-apps/api/core';
import type { SpaceNode } from '../types';

export interface EncryptedVault {
  version: 1 | 2;
  format: 'personal-space-vault';
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
  blobs?: Record<string, string>; // base64 of [12-byte IV + AES-GCM ciphertext]
  updatedAt: number;
}

const VAULT_STORAGE_KEY = 'personal-space-encrypted-vault-v1';
const PBKDF2_ITERATIONS = 200_000;

export const isTauriEnv = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const toBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};

export const fromBase64 = (b64: string): Uint8Array => {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
};

export const generateSaltBase64 = (): string => {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return toBase64(salt);
};

export const deriveAesKey = async (
  masterKey: string,
  saltBase64: string
): Promise<CryptoKey> => {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(masterKey),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(fromBase64(saltBase64)),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
};

export const encryptNodes = async (
  key: CryptoKey,
  saltBase64: string,
  nodes: Record<string, SpaceNode>
): Promise<EncryptedVault> => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(nodes));
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    encoded
  );

  return {
    version: 1,
    format: 'personal-space-vault',
    salt: saltBase64,
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuffer)),
    updatedAt: Date.now(),
  };
};

export const decryptVault = async (
  masterKey: string,
  vault: EncryptedVault
): Promise<{
  key: CryptoKey;
  salt: string;
  nodes: Record<string, SpaceNode>;
}> => {
  if (!vault || vault.format !== 'personal-space-vault' || !vault.salt || !vault.iv || !vault.ciphertext) {
    throw new Error('Неверный формат зашифрованного хранилища');
  }

  const key = await deriveAesKey(masterKey, vault.salt);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(fromBase64(vault.iv)) },
    key,
    toArrayBuffer(fromBase64(vault.ciphertext))
  );

  const json = new TextDecoder().decode(plainBuffer);
  const parsed = JSON.parse(json) as Record<string, SpaceNode>;
  return { key, salt: vault.salt, nodes: parsed };
};

export const loadStoredVault = async (): Promise<EncryptedVault | null> => {
  if (isTauriEnv()) {
    try {
      const raw = await invoke<string | null>('load_vault');
      if (raw) {
        return JSON.parse(raw) as EncryptedVault;
      }
      return null;
    } catch {
      // Fallback to localStorage if invoke fails
    }
  }

  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as EncryptedVault) : null;
  } catch {
    return null;
  }
};

export const saveStoredVault = async (vault: EncryptedVault): Promise<void> => {
  const serialized = JSON.stringify(vault);
  if (isTauriEnv()) {
    await invoke('save_vault', { data: serialized });
    try {
      localStorage.removeItem(VAULT_STORAGE_KEY);
    } catch {
      // Ignore
    }
    return;
  }
  localStorage.setItem(VAULT_STORAGE_KEY, serialized);
};

export const clearStoredVault = async (): Promise<void> => {
  if (isTauriEnv()) {
    try {
      await invoke('clear_vault');
    } catch {
      // ignore
    }
  }
  localStorage.removeItem(VAULT_STORAGE_KEY);
};
