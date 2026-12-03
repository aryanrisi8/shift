import { SCORE_CONFIG, STORAGE_KEYS } from '../config/constants';
import { getBrowserStorage, type StorageLike } from './storage';

export type { StorageLike };

export interface FinalScoreResult {
  finalDistance: number;
  bestDistance: number;
  isNewRecord: boolean;
}

export class ScoreManager {
  private readonly storage: StorageLike | null;
  private distancePixels = 0;
  private bestDistance = 0;
  private locked = false;

  constructor(storage: StorageLike | null = getBrowserStorage()) {
    this.storage = storage;
    this.bestDistance = this.loadBestDistance();
  }

  public addDistancePixels(deltaPixels: number): void {
    if (this.locked || deltaPixels <= 0 || !Number.isFinite(deltaPixels)) {
      return;
    }
    this.distancePixels += deltaPixels;
  }

  public setDistanceMetres(metres: number): void {
    if (this.locked || !Number.isFinite(metres)) {
      return;
    }
    this.distancePixels = Math.max(0, metres) * SCORE_CONFIG.PIXELS_PER_METRE;
  }

  public getDistanceMetres(): number {
    return Math.floor(this.distancePixels / SCORE_CONFIG.PIXELS_PER_METRE);
  }

  public getBestDistance(): number {
    return this.bestDistance;
  }

  public isLocked(): boolean {
    return this.locked;
  }

  public commitFinalScore(): FinalScoreResult {
    this.locked = true;
    const finalDistance = this.getDistanceMetres();
    const isNewRecord = finalDistance > this.bestDistance;

    if (isNewRecord) {
      this.bestDistance = finalDistance;
      this.saveBestDistance(finalDistance);
    }

    return {
      finalDistance,
      bestDistance: this.bestDistance,
      isNewRecord,
    };
  }

  private loadBestDistance(): number {
    if (!this.storage) {
      return 0;
    }

    try {
      const raw = this.storage.getItem(STORAGE_KEYS.BEST_DISTANCE);
      if (raw === null) {
        return 0;
      }
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return 0;
      }
      return Math.floor(parsed);
    } catch {
      return 0;
    }
  }

  private saveBestDistance(distance: number): void {
    if (!this.storage) {
      return;
    }

    try {
      this.storage.setItem(STORAGE_KEYS.BEST_DISTANCE, String(distance));
    } catch {
      // Ignore storage write errors (e.g., private browsing quota or blocked storage).
    }
  }
}
