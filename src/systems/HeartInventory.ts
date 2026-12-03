import { HEART_CONFIG, STORAGE_KEYS } from '../config/constants';
import { getBrowserStorage, type StorageLike } from './storage';

export class HeartInventory {
  private readonly storage: StorageLike | null;
  private count: number;

  constructor(storage: StorageLike | null = getBrowserStorage()) {
    this.storage = storage;
    this.count = this.loadHearts();
  }

  public getCount(): number {
    return this.count;
  }

  public getMaxCount(): number {
    return HEART_CONFIG.MAX_HEARTS;
  }

  public isFull(): boolean {
    return this.count >= HEART_CONFIG.MAX_HEARTS;
  }

  public canRevive(): boolean {
    return this.count > 0;
  }

  public addHeart(): boolean {
    if (this.count >= HEART_CONFIG.MAX_HEARTS) {
      return false;
    }

    this.count += 1;
    this.saveHearts(this.count);
    return true;
  }

  public consumeHeart(): boolean {
    if (this.count <= 0) {
      return false;
    }

    this.count -= 1;
    this.saveHearts(this.count);
    return true;
  }

  public setCount(count: number): number {
    if (!Number.isFinite(count)) {
      return this.count;
    }
    const clamped = Math.min(
      HEART_CONFIG.MAX_HEARTS,
      Math.max(0, Math.floor(count))
    );
    this.count = clamped;
    this.saveHearts(this.count);
    return this.count;
  }

  private loadHearts(): number {
    if (!this.storage) {
      return HEART_CONFIG.INITIAL_HEARTS;
    }

    try {
      const raw = this.storage.getItem(STORAGE_KEYS.HEARTS);
      if (raw === null) {
        return HEART_CONFIG.INITIAL_HEARTS;
      }

      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return HEART_CONFIG.INITIAL_HEARTS;
      }

      return Math.min(HEART_CONFIG.MAX_HEARTS, Math.floor(parsed));
    } catch {
      return HEART_CONFIG.INITIAL_HEARTS;
    }
  }

  private saveHearts(value: number): void {
    if (!this.storage) {
      return;
    }

    try {
      this.storage.setItem(STORAGE_KEYS.HEARTS, String(value));
    } catch {
      // Ignore storage write errors (quota/security restrictions).
    }
  }
}
