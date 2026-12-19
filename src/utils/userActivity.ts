import { invoke } from '@tauri-apps/api/core';

let webLastInputAt = Date.now();
let webListenersAttached = false;

const isTauri = () =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

function ensureWebActivityListeners() {
  if (webListenersAttached || typeof window === 'undefined' || isTauri()) return;
  webListenersAttached = true;
  const markActive = () => {
    webLastInputAt = Date.now();
  };
  window.addEventListener('mousemove', markActive, { passive: true });
  window.addEventListener('mousedown', markActive, { passive: true });
  window.addEventListener('keydown', markActive, { passive: true });
  window.addEventListener('wheel', markActive, { passive: true });
  window.addEventListener('touchstart', markActive, { passive: true });
}

export async function getSystemIdleMs(): Promise<number> {
  if (isTauri()) {
    try {
      return await invoke<number>('get_system_idle_ms');
    } catch {
      return 0;
    }
  }
  ensureWebActivityListeners();
  return Math.max(0, Date.now() - webLastInputAt);
}
