import React, { useEffect, useRef, useState } from 'react';
import { emit, listen } from '@tauri-apps/api/event';
import {
  LogicalPosition,
  currentMonitor,
  getCurrentWindow,
  primaryMonitor,
} from '@tauri-apps/api/window';
import { Send, X, Zap } from 'lucide-react';

export interface QuickCaptureSubmitPayload {
  text: string;
}

const QC_POS_KEY = 'personal-space-quick-capture-pos-v1';
const EDGE_MARGIN = 10;
const WIN_W = 540;
const WIN_H = 230;

interface SavedPos {
  x: number;
  y: number;
}

const loadSavedPos = (): SavedPos | null => {
  try {
    const raw = localStorage.getItem(QC_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedPos>;
    if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
      return { x: parsed.x, y: parsed.y };
    }
    return null;
  } catch {
    return null;
  }
};

const savePos = (pos: SavedPos | null) => {
  try {
    if (pos === null) {
      localStorage.removeItem(QC_POS_KEY);
    } else {
      localStorage.setItem(QC_POS_KEY, JSON.stringify(pos));
    }
  } catch {
    // Ignore storage errors
  }
};

const applySavedPosition = async () => {
  try {
    const win = getCurrentWindow();
    const pos = loadSavedPos();
    if (!pos) {
      await win.center();
      return;
    }
    const mon = (await currentMonitor()) ?? (await primaryMonitor());
    if (!mon) {
      await win.setPosition(new LogicalPosition(Math.round(pos.x), Math.round(pos.y)));
      return;
    }
    const sf = mon.scaleFactor;
    const monX = mon.position.x / sf;
    const monY = mon.position.y / sf;
    const monW = mon.size.width / sf;
    const monH = mon.size.height / sf;
    const cx = Math.min(
      Math.max(monX + EDGE_MARGIN, pos.x),
      monX + monW - WIN_W - EDGE_MARGIN
    );
    const cy = Math.min(
      Math.max(monY + EDGE_MARGIN, pos.y),
      monY + monH - WIN_H - EDGE_MARGIN
    );
    await win.setPosition(new LogicalPosition(Math.round(cx), Math.round(cy)));
  } catch {
    // Ignore positioning errors
  }
};

export const QuickCaptureApp: React.FC = () => {
  const [text, setText] = useState('');
  const [isBursting, setIsBursting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const submittingRef = useRef(false);

  const hideWindow = async () => {
    setText('');
    setIsBursting(false);
    submittingRef.current = false;
    try {
      await getCurrentWindow().hide();
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;

    const onOpen = () => {
      setIsBursting(false);
      submittingRef.current = false;
      void applySavedPosition();
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 30);
    };

    onOpen();

    listen('quick-capture-open', onOpen).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        void hideWindow();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      disposed = true;
      unlisten?.();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, textarea, input')) return;

    const captureEl = e.currentTarget as HTMLElement;
    const pointerId = e.pointerId;
    const startScreenX = e.screenX;
    const startScreenY = e.screenY;
    let dragged = false;
    let disposed = false;

    const win = getCurrentWindow();
    const saved = loadSavedPos();
    let originX = saved?.x ?? 0;
    let originY = saved?.y ?? 0;
    let monX = 0;
    let monY = 0;
    let monW = window.screen.availWidth || 1920;
    let monH = window.screen.availHeight || 1080;
    let ready = false;
    let lastX = originX;
    let lastY = originY;

    (async () => {
      try {
        const mon = (await currentMonitor()) ?? (await primaryMonitor());
        const sf = mon?.scaleFactor ?? 1;
        if (mon) {
          monX = mon.position.x / sf;
          monY = mon.position.y / sf;
          monW = mon.size.width / sf;
          monH = mon.size.height / sf;
        }
        const pos = await win.outerPosition();
        if (!disposed) {
          originX = pos.x / sf;
          originY = pos.y / sf;
          lastX = originX;
          lastY = originY;
          ready = true;
        }
      } catch {
        ready = true;
      }
    })();

    try {
      captureEl.setPointerCapture(pointerId);
    } catch {
      // Ignore
    }

    const onMove = (me: PointerEvent) => {
      if (!ready) return;
      const dx = me.screenX - startScreenX;
      const dy = me.screenY - startScreenY;
      if (!dragged && Math.hypot(dx, dy) >= 4) {
        dragged = true;
      }
      if (!dragged) return;

      const nx = Math.min(
        Math.max(monX + EDGE_MARGIN, originX + dx),
        monX + monW - WIN_W - EDGE_MARGIN
      );
      const ny = Math.min(
        Math.max(monY + EDGE_MARGIN, originY + dy),
        monY + monH - WIN_H - EDGE_MARGIN
      );
      lastX = nx;
      lastY = ny;
      win
        .setPosition(new LogicalPosition(Math.round(nx), Math.round(ny)))
        .catch(() => {});
    };

    const cleanup = () => {
      disposed = true;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (captureEl.hasPointerCapture(pointerId)) {
          captureEl.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore
      }
    };

    const onUp = () => {
      cleanup();
      if (dragged) {
        savePos({ x: lastX, y: lastY });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submittingRef.current) return;
    const trimmed = text.trim();
    if (!trimmed) {
      await hideWindow();
      return;
    }

    submittingRef.current = true;
    setIsBursting(true);
    try {
      await emit<QuickCaptureSubmitPayload>('quick-capture-submit', {
        text: trimmed,
      });
    } catch {
      // Ignore emit error
    }

    window.setTimeout(() => {
      void hideWindow();
    }, 250);
  };

  return (
    <div className="quick-capture-root">
      <form
        className={`quick-capture-card ${isBursting ? 'is-bursting' : ''}`}
        onSubmit={(e) => void handleSubmit(e)}
        onPointerDown={handlePointerDown}
      >
        <div className="quick-capture-glass-sheen" aria-hidden="true" />

        <div className="quick-capture-header" title="Перетащите окно">
          <span className="quick-capture-title-badge">
            <Zap size={14} />
            <span>Быстрая заметка</span>
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="island-icon-btn"
              onClick={() => void hideWindow()}
              title="Закрыть (Esc)"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <textarea
          ref={textareaRef}
          className="quick-capture-textarea"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Запишите мысль..."
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSubmit();
            }
          }}
        />

        <div className="quick-capture-footer">
          <span className="quick-capture-hint">
            Enter — сохранить · Shift+Enter — перенос · Esc — отмена
          </span>
          <button type="submit" className="quick-capture-submit-btn">
            <Send size={13} />
            <span>Сохранить</span>
          </button>
        </div>
      </form>
    </div>
  );
};
