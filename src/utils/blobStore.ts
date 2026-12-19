import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { SpaceNode } from '../types';
import { isTauriEnv } from './crypto';

const DB_NAME = 'personal-space-blobs';
const STORE_NAME = 'blobs';

let activeCryptoKey: CryptoKey | null = null;
const objectUrlCache = new Map<string, string>();
const inFlightLoads = new Map<string, Promise<string>>();

export const setActiveBlobKey = (key: CryptoKey | null) => {
  if (key === null) {
    for (const url of objectUrlCache.values()) {
      URL.revokeObjectURL(url);
    }
    objectUrlCache.clear();
    inFlightLoads.clear();
  }
  activeCryptoKey = key;
};

export const isBlobRef = (src?: string): src is string =>
  Boolean(src && src.startsWith('blob-ref:'));

export const getBlobId = (ref: string): string => ref.slice('blob-ref:'.length);

const createBlobId = () =>
  `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

const openIdb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export const saveRawBlob = async (id: string, bytes: Uint8Array): Promise<void> => {
  if (isTauriEnv()) {
    await invoke('save_blob', { id, data: Array.from(bytes) });
    return;
  }
  const db = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(bytes, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

export const loadRawBlob = async (id: string): Promise<Uint8Array | null> => {
  if (isTauriEnv()) {
    const res = await invoke<number[] | null>('load_blob', { id });
    return res ? new Uint8Array(res) : null;
  }
  const db = await openIdb();
  return new Promise<Uint8Array | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => {
      const val = req.result;
      resolve(val instanceof Uint8Array ? val : null);
    };
    req.onerror = () => reject(req.error);
  });
};

export const clearAllBlobs = async (): Promise<void> => {
  if (!isTauriEnv()) {
    try {
      const db = await openIdb();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignore
    }
  }
};

const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
};

const dataUrlToBytes = async (dataUrl: string): Promise<{ bytes: Uint8Array; mime: string }> => {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const buf = await blob.arrayBuffer();
  return { bytes: new Uint8Array(buf), mime: blob.type || 'image/png' };
};

export const encryptBytes = async (
  key: CryptoKey,
  plainBytes: Uint8Array
): Promise<Uint8Array> => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(plainBytes)
  );
  const cipher = new Uint8Array(cipherBuf);
  const combined = new Uint8Array(12 + cipher.length);
  combined.set(iv, 0);
  combined.set(cipher, 12);
  return combined;
};

export const decryptBytes = async (
  key: CryptoKey,
  combined: Uint8Array
): Promise<Uint8Array> => {
  const iv = combined.subarray(0, 12);
  const cipher = combined.subarray(12);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(cipher)
  );
  return new Uint8Array(plainBuf);
};

export const storeEncryptedImage = async (
  input: File | string
): Promise<string> => {
  if (!activeCryptoKey) {
    if (typeof input === 'string') return input;
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsDataURL(input);
    });
  }

  let plainBytes: Uint8Array;
  let mime = 'image/png';

  if (typeof input === 'string') {
    const parsed = await dataUrlToBytes(input);
    plainBytes = parsed.bytes;
    mime = parsed.mime;
  } else {
    mime = input.type || 'image/png';
    plainBytes = new Uint8Array(await input.arrayBuffer());
  }

  const id = createBlobId();
  const encrypted = await encryptBytes(activeCryptoKey, plainBytes);
  await saveRawBlob(id, encrypted);

  const ref = `blob-ref:${id}`;
  const objectUrl = URL.createObjectURL(
    new Blob([toArrayBuffer(plainBytes)], { type: mime })
  );
  objectUrlCache.set(ref, objectUrl);
  return ref;
};

export const resolveBlobUrl = async (ref: string): Promise<string> => {
  if (!isBlobRef(ref)) return ref;
  const cached = objectUrlCache.get(ref);
  if (cached) return cached;

  const existingPromise = inFlightLoads.get(ref);
  if (existingPromise) return existingPromise;

  const loadPromise = (async () => {
    try {
      if (!activeCryptoKey) return '';
      const id = getBlobId(ref);
      const encrypted = await loadRawBlob(id);
      if (!encrypted) return '';
      const plain = await decryptBytes(activeCryptoKey, encrypted);
      const url = URL.createObjectURL(new Blob([toArrayBuffer(plain)]));
      objectUrlCache.set(ref, url);
      return url;
    } catch {
      return '';
    } finally {
      inFlightLoads.delete(ref);
    }
  })();

  inFlightLoads.set(ref, loadPromise);
  return loadPromise;
};

export const useResolvedImage = (src?: string): string | undefined => {
  const [resolved, setResolved] = useState<string | undefined>(() => {
    if (!src) return undefined;
    if (!isBlobRef(src)) return src;
    return objectUrlCache.get(src);
  });

  useEffect(() => {
    if (!src) {
      setResolved(undefined);
      return;
    }
    if (!isBlobRef(src)) {
      setResolved(src);
      return;
    }
    const cached = objectUrlCache.get(src);
    if (cached) {
      setResolved(cached);
      return;
    }
    let alive = true;
    resolveBlobUrl(src).then((url) => {
      if (alive && url) setResolved(url);
    });
    return () => {
      alive = false;
    };
  }, [src]);

  return resolved;
};

const shouldMigrateDataUrl = (url?: string): url is string =>
  Boolean(
    url &&
      url.startsWith('data:image/') &&
      !url.startsWith('data:image/svg+xml') &&
      url.length > 2048
  );

export const migrateNodesToBlobs = async (
  key: CryptoKey,
  nodes: Record<string, SpaceNode>
): Promise<{ nodes: Record<string, SpaceNode>; migrated: boolean }> => {
  setActiveBlobKey(key);
  let migrated = false;
  const next: Record<string, SpaceNode> = {};

  for (const [id, node] of Object.entries(nodes)) {
    if (node.type === 'tile') {
      if (shouldMigrateDataUrl(node.coverImage)) {
        migrated = true;
        const ref = await storeEncryptedImage(node.coverImage);
        next[id] = { ...node, coverImage: ref };
      } else {
        next[id] = node;
      }
      continue;
    }

    if (node.type === 'note') {
      let updated = node;
      if (shouldMigrateDataUrl(node.coverImage)) {
        migrated = true;
        const ref = await storeEncryptedImage(node.coverImage);
        updated = { ...updated, coverImage: ref };
      }
      if (node.images && node.images.length > 0) {
        const nextImages = await Promise.all(
          node.images.map(async (img) => {
            if (shouldMigrateDataUrl(img.dataUrl)) {
              migrated = true;
              const ref = await storeEncryptedImage(img.dataUrl);
              return { ...img, dataUrl: ref };
            }
            return img;
          })
        );
        updated = { ...updated, images: nextImages };
      }
      next[id] = updated;
      continue;
    }

    if (node.type === 'album') {
      if (node.photos.length > 0) {
        const nextPhotos = await Promise.all(
          node.photos.map(async (ph) => {
            if (shouldMigrateDataUrl(ph.dataUrl)) {
              migrated = true;
              const ref = await storeEncryptedImage(ph.dataUrl);
              return { ...ph, dataUrl: ref };
            }
            return ph;
          })
        );
        next[id] = { ...node, photos: nextPhotos };
      } else {
        next[id] = node;
      }
      continue;
    }

    next[id] = node;
  }

  return { nodes: next, migrated };
};

export const collectReferencedBlobIds = (
  nodes: Record<string, SpaceNode>
): string[] => {
  const ids = new Set<string>();
  for (const node of Object.values(nodes)) {
    if (node.type === 'tile' && isBlobRef(node.coverImage)) {
      ids.add(getBlobId(node.coverImage));
    } else if (node.type === 'note') {
      if (isBlobRef(node.coverImage)) ids.add(getBlobId(node.coverImage));
      node.images?.forEach((img) => {
        if (isBlobRef(img.dataUrl)) ids.add(getBlobId(img.dataUrl));
      });
    } else if (node.type === 'album') {
      node.photos.forEach((ph) => {
        if (isBlobRef(ph.dataUrl)) ids.add(getBlobId(ph.dataUrl));
      });
    } else if (node.type === 'tracker') {
      if (isBlobRef(node.coverImage)) ids.add(getBlobId(node.coverImage));
    } else if (node.type === 'streak') {
      if (isBlobRef(node.coverImage)) ids.add(getBlobId(node.coverImage));
    } else if (node.type === 'board') {
      if (isBlobRef(node.coverImage)) ids.add(getBlobId(node.coverImage));
      node.cards.forEach((card) => {
        card.images?.forEach((img) => {
          if (isBlobRef(img.dataUrl)) ids.add(getBlobId(img.dataUrl));
        });
      });
    } else if (node.type === 'pomodoro') {
      if (isBlobRef(node.coverImage)) ids.add(getBlobId(node.coverImage));
    } else if (node.type === 'deadline') {
      if (isBlobRef(node.coverImage)) ids.add(getBlobId(node.coverImage));
    } else if (node.type === 'activity') {
      if (isBlobRef(node.coverImage)) ids.add(getBlobId(node.coverImage));
    } else if (node.type === 'timer') {
      if (isBlobRef(node.coverImage)) ids.add(getBlobId(node.coverImage));
    } else if (node.type === 'reminder') {
      if (isBlobRef(node.coverImage)) ids.add(getBlobId(node.coverImage));
    } else if (node.type === 'counter') {
      if (isBlobRef(node.coverImage)) ids.add(getBlobId(node.coverImage));
    }
  }
  return Array.from(ids);
};

export const pruneUnusedBlobs = async (
  nodes: Record<string, SpaceNode>
): Promise<number> => {
  const keepIds = collectReferencedBlobIds(nodes);
  if (isTauriEnv()) {
    try {
      return await invoke<number>('prune_blobs', { keepIds });
    } catch {
      return 0;
    }
  }
  try {
    const keepSet = new Set(keepIds);
    const db = await openIdb();
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    const toDelete = keys.filter(
      (k): k is string => typeof k === 'string' && !keepSet.has(k)
    );
    if (toDelete.length === 0) return 0;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      toDelete.forEach((k) => store.delete(k));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    return toDelete.length;
  } catch {
    return 0;
  }
};
