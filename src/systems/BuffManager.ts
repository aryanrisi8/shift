import {
  BUFF_CONFIG,
  type ActiveBuffType,
  type CollectibleType,
} from '../config/constants';

export type MysteryRewardType = 'SHIELD' | 'MULTIPLIER_2X' | 'INVINCIBILITY';
export type TemporaryBuffCollectible = Exclude<CollectibleType, 'HEART'>;
export type HazardCollisionOutcome = 'IMMUNE' | 'SHIELD_ABSORBED' | 'LETHAL';

export interface AppliedBuffOutcome {
  sourceType: TemporaryBuffCollectible;
  resolvedType: ActiveBuffType;
  wasMystery: boolean;
  previousBuff: ActiveBuffType | null;
  replacedBuff: ActiveBuffType | null;
  wasRefreshed: boolean;
}

export interface BuffChangeEvent {
  reason: 'ACQUIRED' | 'REPLACED' | 'REFRESHED' | 'CONSUMED' | 'EXPIRED' | 'RESET' | 'REVIVE';
  previousBuff: ActiveBuffType | null;
  currentBuff: ActiveBuffType | null;
  wasMystery?: boolean;
}

export type BuffChangeListener = (event: BuffChangeEvent) => void;

export class BuffManager {
  private readonly rng: () => number;
  private readonly listeners = new Set<BuffChangeListener>();

  private activeBuff: ActiveBuffType | null = null;
  private invincibilityRemainingMs = 0;
  private multiplier2xRemainingMs = 0;
  private reviveProtectionRemainingMs = 0;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  public static resolveMysteryReward(roll: number): MysteryRewardType {
    const safeRoll = Number.isFinite(roll)
      ? Math.min(Math.max(roll, 0), 0.999999999999)
      : 0;
    const weights = BUFF_CONFIG.MYSTERY_WEIGHTS;

    if (safeRoll < weights.SHIELD) {
      return 'SHIELD';
    }
    if (safeRoll < weights.SHIELD + weights.MULTIPLIER_2X) {
      return 'MULTIPLIER_2X';
    }
    return 'INVINCIBILITY';
  }

  public subscribe(listener: BuffChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public applyCollectible(type: TemporaryBuffCollectible): AppliedBuffOutcome {
    const wasMystery = type === 'MYSTERY';
    const resolvedType: ActiveBuffType = wasMystery
      ? BuffManager.resolveMysteryReward(this.rng())
      : type;

    return this.applyResolvedReward(type, resolvedType, wasMystery);
  }

  public applyForcedMystery(forcedOutcome: MysteryRewardType): AppliedBuffOutcome {
    return this.applyResolvedReward('MYSTERY', forcedOutcome, true);
  }

  public forceActivateBuff(type: ActiveBuffType): AppliedBuffOutcome {
    return this.applyResolvedReward(type, type, false);
  }

  public expireTimedBuffs(): void {
    const prev = this.activeBuff;
    this.invincibilityRemainingMs = 0;
    this.multiplier2xRemainingMs = 0;

    if (prev === 'INVINCIBILITY' || prev === 'MULTIPLIER_2X') {
      this.activeBuff = null;
      this.emitChange({
        reason: 'EXPIRED',
        previousBuff: prev,
        currentBuff: null,
      });
    }
  }

  public refreshTimedBuffs(): {
    refreshedInvincibility: boolean;
    refreshedMultiplier2x: boolean;
  } {
    const refreshedInvincibility = this.activeBuff === 'INVINCIBILITY';
    const refreshedMultiplier2x = this.activeBuff === 'MULTIPLIER_2X';

    if (refreshedInvincibility) {
      this.invincibilityRemainingMs = BUFF_CONFIG.INVINCIBILITY_DURATION_MS;
      this.emitChange({
        reason: 'REFRESHED',
        previousBuff: 'INVINCIBILITY',
        currentBuff: 'INVINCIBILITY',
      });
    } else if (refreshedMultiplier2x) {
      this.multiplier2xRemainingMs = BUFF_CONFIG.MULTIPLIER_2X_DURATION_MS;
      this.emitChange({
        reason: 'REFRESHED',
        previousBuff: 'MULTIPLIER_2X',
        currentBuff: 'MULTIPLIER_2X',
      });
    }

    return { refreshedInvincibility, refreshedMultiplier2x };
  }

  private applyResolvedReward(
    sourceType: TemporaryBuffCollectible,
    resolvedType: ActiveBuffType,
    wasMystery: boolean
  ): AppliedBuffOutcome {
    const previousBuff = this.activeBuff;
    const isSameBuff = previousBuff === resolvedType;
    const replacedBuff = previousBuff !== null && !isSameBuff ? previousBuff : null;

    // Single active buff slot: clear any previous buff timers immediately.
    this.invincibilityRemainingMs = 0;
    this.multiplier2xRemainingMs = 0;
    this.activeBuff = resolvedType;

    if (resolvedType === 'INVINCIBILITY') {
      this.invincibilityRemainingMs = BUFF_CONFIG.INVINCIBILITY_DURATION_MS;
    } else if (resolvedType === 'MULTIPLIER_2X') {
      this.multiplier2xRemainingMs = BUFF_CONFIG.MULTIPLIER_2X_DURATION_MS;
    }

    this.emitChange({
      reason: replacedBuff ? 'REPLACED' : isSameBuff ? 'REFRESHED' : 'ACQUIRED',
      previousBuff,
      currentBuff: resolvedType,
      wasMystery,
    });

    return {
      sourceType,
      resolvedType,
      wasMystery,
      previousBuff,
      replacedBuff,
      wasRefreshed: isSameBuff,
    };
  }

  public onHazardCollision(): HazardCollisionOutcome {
    // Invincibility buff or post-revive protection grants immunity to all hazards.
    if (this.isInvincible() || this.reviveProtectionRemainingMs > 0) {
      return 'IMMUNE';
    }

    // Shield absorbs 1 fatal hazard collision and leaves the single slot empty.
    if (this.activeBuff === 'SHIELD') {
      this.activeBuff = null;
      this.emitChange({
        reason: 'CONSUMED',
        previousBuff: 'SHIELD',
        currentBuff: null,
      });
      return 'SHIELD_ABSORBED';
    }

    // Wings and 2X never protect against spike/hazard collisions.
    return 'LETHAL';
  }

  public consumeWingsForRescue(): boolean {
    if (this.activeBuff !== 'WINGS') {
      return false;
    }

    this.activeBuff = null;
    this.emitChange({
      reason: 'CONSUMED',
      previousBuff: 'WINGS',
      currentBuff: null,
    });
    return true;
  }

  public prepareForRevive(): void {
    const previous = this.activeBuff;
    // Revival preserves remaining 2X multiplier, clears Shield/Wings, and grants 3s protection.
    if (this.activeBuff !== 'MULTIPLIER_2X') {
      this.activeBuff = null;
      this.invincibilityRemainingMs = 0;
    }
    this.reviveProtectionRemainingMs = BUFF_CONFIG.REVIVE_INVINCIBILITY_DURATION_MS;

    this.emitChange({
      reason: 'REVIVE',
      previousBuff: previous,
      currentBuff: this.activeBuff,
    });
  }

  public update(deltaMs: number): void {
    if (deltaMs <= 0 || !Number.isFinite(deltaMs)) {
      return;
    }

    if (this.reviveProtectionRemainingMs > 0) {
      this.reviveProtectionRemainingMs = Math.max(
        0,
        this.reviveProtectionRemainingMs - deltaMs
      );
    }

    if (this.activeBuff === 'INVINCIBILITY' && this.invincibilityRemainingMs > 0) {
      this.invincibilityRemainingMs = Math.max(0, this.invincibilityRemainingMs - deltaMs);
      if (this.invincibilityRemainingMs === 0) {
        this.activeBuff = null;
        this.emitChange({
          reason: 'EXPIRED',
          previousBuff: 'INVINCIBILITY',
          currentBuff: null,
        });
      }
    } else if (this.activeBuff === 'MULTIPLIER_2X' && this.multiplier2xRemainingMs > 0) {
      this.multiplier2xRemainingMs = Math.max(0, this.multiplier2xRemainingMs - deltaMs);
      if (this.multiplier2xRemainingMs === 0) {
        this.activeBuff = null;
        this.emitChange({
          reason: 'EXPIRED',
          previousBuff: 'MULTIPLIER_2X',
          currentBuff: null,
        });
      }
    }
  }

  public reset(): void {
    const prev = this.activeBuff;
    this.activeBuff = null;
    this.invincibilityRemainingMs = 0;
    this.multiplier2xRemainingMs = 0;
    this.reviveProtectionRemainingMs = 0;

    if (prev !== null) {
      this.emitChange({
        reason: 'RESET',
        previousBuff: prev,
        currentBuff: null,
      });
    }
  }

  public destroy(): void {
    this.listeners.clear();
  }

  public getActiveBuff(): ActiveBuffType | null {
    return this.activeBuff;
  }

  public hasShield(): boolean {
    return this.activeBuff === 'SHIELD';
  }

  public isInvincible(): boolean {
    return this.activeBuff === 'INVINCIBILITY' && this.invincibilityRemainingMs > 0;
  }

  public isHazardImmune(): boolean {
    return this.isInvincible() || this.reviveProtectionRemainingMs > 0;
  }

  public getInvincibilityRemainingMs(): number {
    return this.activeBuff === 'INVINCIBILITY' ? this.invincibilityRemainingMs : 0;
  }

  public getReviveProtectionRemainingMs(): number {
    return this.reviveProtectionRemainingMs;
  }

  public hasMultiplier2x(): boolean {
    return this.activeBuff === 'MULTIPLIER_2X' && this.multiplier2xRemainingMs > 0;
  }

  public getMultiplier2xRemainingMs(): number {
    return this.activeBuff === 'MULTIPLIER_2X' ? this.multiplier2xRemainingMs : 0;
  }

  public hasWings(): boolean {
    return this.activeBuff === 'WINGS';
  }

  public getActiveTimedProgress(): { remainingMs: number; totalMs: number } | null {
    if (this.activeBuff === 'INVINCIBILITY' && this.invincibilityRemainingMs > 0) {
      return {
        remainingMs: this.invincibilityRemainingMs,
        totalMs: BUFF_CONFIG.INVINCIBILITY_DURATION_MS,
      };
    }
    if (this.activeBuff === 'MULTIPLIER_2X' && this.multiplier2xRemainingMs > 0) {
      return {
        remainingMs: this.multiplier2xRemainingMs,
        totalMs: BUFF_CONFIG.MULTIPLIER_2X_DURATION_MS,
      };
    }
    return null;
  }

  public getScoreMultiplier(): number {
    return this.hasMultiplier2x() ? 2 : 1;
  }

  private emitChange(event: BuffChangeEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}
