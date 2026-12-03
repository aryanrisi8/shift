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
  private actualWorldPixels = 0;
  private distancePixels = 0;
  private bestDistance = 0;
  private locked = false;

  constructor(storage: StorageLike | null = getBrowserStorage()) {
    this.storage = storage;
    this.bestDistance = this.loadBestDistance();
  }

  public addDistancePixels(worldDeltaPixels: number, scoreMultiplier = 1): void {
    if (
      this.locked ||
      worldDeltaPixels <= 0 ||
      !Number.isFinite(worldDeltaPixels) ||
      !Number.isFinite(scoreMultiplier) ||
      scoreMultiplier <= 0
    ) {
      return;
    }

    // Actual distance drives difficulty/speed/phases and is never multiplied.
    this.actualWorldPixels += worldDeltaPixels;
    // Scoring distance drives displayed distance and best-score persistence.
    this.distancePixels += worldDeltaPixels * scoreMultiplier;
  }

  public setDistanceMetres(metres: number): void {
    if (this.locked || !Number.isFinite(metres)) {
      return;
    }
    const pixels = Math.max(0, metres) * SCORE_CONFIG.PIXELS_PER_METRE;
    this.actualWorldPixels = pixels;
    this.distancePixels = pixels;
  }

  public reset(): void {
    this.actualWorldPixels = 0;
    this.distancePixels = 0;
    this.locked = false;
  }

  public getActualWorldDistanceMetres(): number {
    return Math.floor(this.actualWorldPixels / SCORE_CONFIG.PIXELS_PER_METRE);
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
