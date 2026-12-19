export type PomodoroSoundId = 'chime' | 'bell' | 'digital' | 'wood' | 'zen';

export interface PomodoroSoundSettings {
  enabled: boolean;
  volume: number; // 0 - 100
  soundId: PomodoroSoundId;
  playOnFocusTarget: boolean;
}

const SOUND_SETTINGS_KEY = 'personal-space-pomo-sound-v1';

export const POMODORO_SOUND_OPTIONS: {
  id: PomodoroSoundId;
  label: string;
}[] = [
  { id: 'chime', label: 'Колокольчик' },
  { id: 'bell', label: 'Звонок' },
  { id: 'digital', label: 'Цифровой' },
  { id: 'wood', label: 'Дерево' },
  { id: 'zen', label: 'Дзен' },
];

const DEFAULT_SETTINGS: PomodoroSoundSettings = {
  enabled: true,
  volume: 65,
  soundId: 'chime',
  playOnFocusTarget: true,
};

export function getPomodoroSoundSettings(): PomodoroSoundSettings {
  try {
    const raw = localStorage.getItem(SOUND_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PomodoroSoundSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      volume:
        typeof parsed.volume === 'number'
          ? Math.max(0, Math.min(100, parsed.volume))
          : DEFAULT_SETTINGS.volume,
      soundId: POMODORO_SOUND_OPTIONS.some((o) => o.id === parsed.soundId)
        ? (parsed.soundId as PomodoroSoundId)
        : DEFAULT_SETTINGS.soundId,
      playOnFocusTarget:
        typeof parsed.playOnFocusTarget === 'boolean'
          ? parsed.playOnFocusTarget
          : true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function savePomodoroSoundSettings(
  settings: PomodoroSoundSettings
): void {
  try {
    localStorage.setItem(SOUND_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

const playTone = (
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  peakGain: number,
  endFreq?: number
) => {
  const start = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peakGain, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
};

export function playPomodoroSound(
  override?: Partial<PomodoroSoundSettings>
): void {
  try {
    const base = getPomodoroSoundSettings();
    const settings = { ...base, ...override };
    if (!settings.enabled || settings.volume <= 0) return;

    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const gainScale = (settings.volume / 100) * 0.32;

    switch (settings.soundId) {
      case 'chime':
        // ~2.3s gentle 3-note ascending chime + soft repeat
        playTone(ctx, 523.25, 0, 0.55, 'sine', gainScale);
        playTone(ctx, 659.25, 0.22, 0.55, 'sine', gainScale * 0.9);
        playTone(ctx, 783.99, 0.44, 0.75, 'sine', gainScale);
        playTone(ctx, 1046.5, 0.68, 0.95, 'sine', gainScale * 0.85);
        playTone(ctx, 783.99, 1.35, 0.65, 'sine', gainScale * 0.55);
        playTone(ctx, 1046.5, 1.58, 0.85, 'sine', gainScale * 0.65);
        break;
      case 'bell':
        // ~2.6s resonant double desk bell
        playTone(ctx, 1046.5, 0, 1.0, 'sine', gainScale);
        playTone(ctx, 2093, 0, 0.55, 'sine', gainScale * 0.28);
        playTone(ctx, 1046.5, 0.55, 1.0, 'sine', gainScale * 0.9);
        playTone(ctx, 2093, 0.55, 0.55, 'sine', gainScale * 0.24);
        playTone(ctx, 1046.5, 1.25, 1.35, 'sine', gainScale * 0.75);
        break;
      case 'digital':
        // ~2.1s crisp 4-pulse alarm sequence
        playTone(ctx, 987.77, 0, 0.16, 'triangle', gainScale * 0.9);
        playTone(ctx, 1318.51, 0.2, 0.22, 'triangle', gainScale * 0.95);
        playTone(ctx, 987.77, 0.6, 0.16, 'triangle', gainScale * 0.9);
        playTone(ctx, 1318.51, 0.8, 0.22, 'triangle', gainScale * 0.95);
        playTone(ctx, 987.77, 1.2, 0.16, 'triangle', gainScale * 0.85);
        playTone(ctx, 1318.51, 1.4, 0.35, 'triangle', gainScale * 0.95);
        break;
      case 'wood':
        // ~2.0s warm marimba arpeggio
        playTone(ctx, 392.0, 0, 0.28, 'sine', gainScale, 330);
        playTone(ctx, 493.88, 0.24, 0.28, 'sine', gainScale * 0.95, 440);
        playTone(ctx, 587.33, 0.48, 0.32, 'sine', gainScale, 523.25);
        playTone(ctx, 783.99, 0.74, 0.45, 'sine', gainScale * 0.9, 659.25);
        playTone(ctx, 587.33, 1.25, 0.3, 'sine', gainScale * 0.75, 523.25);
        playTone(ctx, 783.99, 1.5, 0.5, 'sine', gainScale * 0.85, 659.25);
        break;
      case 'zen':
        // ~3.2s deep resonant gong
        playTone(ctx, 220.0, 0, 2.8, 'sine', gainScale);
        playTone(ctx, 329.63, 0.04, 2.3, 'sine', gainScale * 0.4);
        playTone(ctx, 440.0, 0.08, 1.8, 'sine', gainScale * 0.2);
        playTone(ctx, 220.0, 1.1, 2.1, 'sine', gainScale * 0.45);
        break;
    }
  } catch {
    // Ignore audio errors if blocked by browser policy
  }
}
