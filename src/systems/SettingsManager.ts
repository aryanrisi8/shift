import { STORAGE_KEYS } from '../config/constants';
import { getBrowserStorage, type StorageLike } from './storage';

export interface GameSettings {
  screenShake: boolean;
  particleEffects: boolean;
  backgroundEffects: boolean;
}

export type SettingKey = keyof GameSettings;
export type SettingsChangeListener = (settings: GameSettings) => void;

export const DEFAULT_GAME_SETTINGS: Readonly<GameSettings> = {
  screenShake: true,
  particleEffects: true,
  backgroundEffects: true,
};

export class SettingsManager {
  private readonly storage: StorageLike | null;
  private readonly listeners = new Set<SettingsChangeListener>();
  private settings: GameSettings;

  constructor(storage: StorageLike | null = getBrowserStorage()) {
    this.storage = storage;
    this.settings = this.loadSettings();
  }

  public getSettings(): GameSettings {
    return { ...this.settings };
  }

  public isScreenShakeEnabled(): boolean {
    return this.settings.screenShake;
  }

  public isParticleEffectsEnabled(): boolean {
    return this.settings.particleEffects;
  }

  public isBackgroundEffectsEnabled(): boolean {
    return this.settings.backgroundEffects;
  }

  public setSetting(key: SettingKey, value: boolean): GameSettings {
    const normalized = Boolean(value);
    if (this.settings[key] === normalized) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      [key]: normalized,
    };
    this.saveSettings();
    this.notifyListeners();
    return this.getSettings();
  }

  public toggleSetting(key: SettingKey): boolean {
    const nextValue = !this.settings[key];
    this.setSetting(key, nextValue);
    return nextValue;
  }

  public updateSettings(partial: Partial<GameSettings>): GameSettings {
    const next: GameSettings = {
      screenShake:
        typeof partial.screenShake === 'boolean'
          ? partial.screenShake
          : this.settings.screenShake,
      particleEffects:
        typeof partial.particleEffects === 'boolean'
          ? partial.particleEffects
          : this.settings.particleEffects,
      backgroundEffects:
        typeof partial.backgroundEffects === 'boolean'
          ? partial.backgroundEffects
          : this.settings.backgroundEffects,
    };

    if (
      next.screenShake === this.settings.screenShake &&
      next.particleEffects === this.settings.particleEffects &&
      next.backgroundEffects === this.settings.backgroundEffects
    ) {
      return this.getSettings();
    }

    this.settings = next;
    this.saveSettings();
    this.notifyListeners();
    return this.getSettings();
  }

  public reset(): GameSettings {
    this.settings = { ...DEFAULT_GAME_SETTINGS };
    this.saveSettings();
    this.notifyListeners();
    return this.getSettings();
  }

  public subscribe(listener: SettingsChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public destroy(): void {
    this.listeners.clear();
  }

  private notifyListeners(): void {
    const snapshot = this.getSettings();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private loadSettings(): GameSettings {
    if (!this.storage) {
      return { ...DEFAULT_GAME_SETTINGS };
    }

    try {
      const raw = this.storage.getItem(STORAGE_KEYS.SETTINGS);
      if (!raw) {
        return { ...DEFAULT_GAME_SETTINGS };
      }

      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        return { ...DEFAULT_GAME_SETTINGS };
      }

      const record = parsed as Record<string, unknown>;
      return {
        screenShake:
          typeof record.screenShake === 'boolean'
            ? record.screenShake
            : DEFAULT_GAME_SETTINGS.screenShake,
        particleEffects:
          typeof record.particleEffects === 'boolean'
            ? record.particleEffects
            : DEFAULT_GAME_SETTINGS.particleEffects,
        backgroundEffects:
          typeof record.backgroundEffects === 'boolean'
            ? record.backgroundEffects
            : DEFAULT_GAME_SETTINGS.backgroundEffects,
      };
    } catch {
      return { ...DEFAULT_GAME_SETTINGS };
    }
  }

  private saveSettings(): void {
    if (!this.storage) {
      return;
    }

    try {
      this.storage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(this.settings));
    } catch {
      // Ignore storage write failures (e.g. private mode / quota errors).
    }
  }
}
