import {
  COLLECTIBLE_CONFIG,
  SPAWN_CONFIG,
  type Dimension,
  type HazardDimension,
} from '../config/constants';
import {
  OBSTACLE_PATTERNS,
  type ObstaclePattern,
  type PatternCategory,
  type PatternIntensity,
} from '../config/patterns';
import { resolvePatternGeometryForSpeed } from '../config/patternGeometry';
import type { DifficultyManager } from './DifficultyManager';

export interface PatternGeneratorOptions {
  patterns?: readonly ObstaclePattern[];
  seed?: number;
  difficultyManager?: DifficultyManager;
}

export interface PatternGeneratorDebugState {
  lastPatternId: string | null;
  lastIntensity: PatternIntensity | null;
  lastPatternWasRecovery: boolean;
  patternsSinceRecovery: number;
  nextRecoveryThreshold: number;
  lastSelectionMs: number;
}

function nowMs(): number {
  const perf = globalThis.performance;
  return perf ? perf.now() : Date.now();
}

type LeadDimension = Dimension | 'NEUTRAL';

const RECENT_ID_WINDOW = 14;
const RECENT_CATEGORY_WINDOW = 4;
const EARLY_RECOVERY_CHANCE_AFTER_HIGH = 0.15;

// Slight weighting nudge so encounter distribution closely reflects
// the 30% JUMP / 25% SWITCH / 35% COMBINATION / 10% RECOVERY design balance.
const CATEGORY_BASE_WEIGHTS: Record<PatternCategory, number> = {
  JUMP: 1.0,
  SWITCH: 0.98,
  COMBINATION: 1.24,
  RECOVERY: 1.0,
};

export class PatternGenerator {
  private readonly patterns: readonly ObstaclePattern[];
  private readonly recoveryPatterns: readonly ObstaclePattern[];
  private readonly actionPatterns: readonly ObstaclePattern[];
  private readonly difficultyManager?: DifficultyManager;
  private rngState: number;

  private lastPatternId: string | null = null;
  private lastRecoveryId: string | null = null;
  private lastIntensity: PatternIntensity | null = null;
  private lastPatternWasRecovery = false;

  private readonly recentIds: string[] = [];
  private readonly recentCategories: PatternCategory[] = [];
  private readonly recentLeadDimensions: LeadDimension[] = [];
  private readonly selectionCounts = new Map<string, number>();

  private patternsSinceRecovery = 0;
  private patternsSinceReward = 0;
  private patternsSinceHeart = 0;
  private patternsSinceWings = 0;
  private nextRecoveryThreshold: number;
  private lastSelectionMs = 0;

  constructor(options: PatternGeneratorOptions = {}) {
    this.patterns = options.patterns ?? OBSTACLE_PATTERNS;
    this.recoveryPatterns = this.patterns.filter((p) => p.category === 'RECOVERY');
    this.actionPatterns = this.patterns.filter((p) => p.category !== 'RECOVERY');
    this.difficultyManager = options.difficultyManager;

    const initialSeed = options.seed ?? Date.now();
    this.rngState = (initialSeed >>> 0) || 1;
    this.nextRecoveryThreshold = this.pickRecoveryThreshold();
  }

  public nextPattern(): ObstaclePattern {
    const startedAt = nowMs();
    let selected: ObstaclePattern;

    // Open runs with a fair, approachable LOW-intensity action pattern valid at current speed.
    if (this.lastPatternId === null) {
      const speedSafeAction = this.getSpeedAllowedPool(this.actionPatterns);
      const openers = speedSafeAction.filter((p) => p.intensity === 'LOW');
      const pool = openers.length > 0 ? openers : speedSafeAction;
      selected = this.commitSelection(this.pickWeighted(pool), false);
    } else if (this.shouldInsertRecovery()) {
      // Insert recovery corridors at varied intervals or probabilistically after intense sequences.
      const speedSafeRecovery = this.getSpeedAllowedPool(this.recoveryPatterns);
      const recoveryPool = speedSafeRecovery.filter(
        (p) => p.id !== this.lastRecoveryId
      );
      const pool = recoveryPool.length > 0 ? recoveryPool : speedSafeRecovery;
      selected = this.commitSelection(this.pickWeighted(pool), true);
    } else {
      const candidates = this.selectActionCandidates();
      selected = this.commitSelection(this.pickWeighted(candidates), false);
    }

    this.lastSelectionMs = nowMs() - startedAt;
    return selected;
  }

  public reset(seed?: number): void {
    if (seed !== undefined) {
      this.rngState = (seed >>> 0) || 1;
    }
    this.lastPatternId = null;
    this.lastRecoveryId = null;
    this.lastIntensity = null;
    this.lastPatternWasRecovery = false;
    this.lastSelectionMs = 0;
    this.recentIds.length = 0;
    this.recentCategories.length = 0;
    this.recentLeadDimensions.length = 0;
    this.selectionCounts.clear();
    this.patternsSinceRecovery = 0;
    this.patternsSinceReward = 0;
    this.patternsSinceHeart = 0;
    this.patternsSinceWings = 0;
    this.nextRecoveryThreshold = this.pickRecoveryThreshold();
  }

  public getSelectionState(): PatternGeneratorDebugState {
    return {
      lastPatternId: this.lastPatternId,
      lastIntensity: this.lastIntensity,
      lastPatternWasRecovery: this.lastPatternWasRecovery,
      patternsSinceRecovery: this.patternsSinceRecovery,
      nextRecoveryThreshold: this.nextRecoveryThreshold,
      lastSelectionMs: Number(this.lastSelectionMs.toFixed(2)),
    };
  }

  private getSpeedAllowedPool(source: readonly ObstaclePattern[]): readonly ObstaclePattern[] {
    if (!this.difficultyManager) {
      return source;
    }
    return this.difficultyManager.getAllowedPatterns(source);
  }

  private shouldInsertRecovery(): boolean {
    if (this.recoveryPatterns.length === 0) {
      return false;
    }

    if (this.patternsSinceRecovery >= this.nextRecoveryThreshold) {
      return true;
    }

    const weights = this.difficultyManager?.getPatternWeights();
    const minInterval =
      weights?.recoveryMinInterval ?? SPAWN_CONFIG.BREATHING_INTERVAL_MIN;
    const earlyChance =
      weights?.earlyRecoveryChance ?? EARLY_RECOVERY_CHANCE_AFTER_HIGH;

    if (
      this.patternsSinceRecovery >= minInterval &&
      this.lastIntensity === 'HIGH' &&
      this.random() < earlyChance
    ) {
      return true;
    }

    return false;
  }

  private selectActionCandidates(): readonly ObstaclePattern[] {
    const canSpawnReward =
      this.patternsSinceReward >= COLLECTIBLE_CONFIG.MIN_PATTERNS_BETWEEN_REWARDS;
    const canSpawnHeart =
      canSpawnReward &&
      this.patternsSinceHeart >= COLLECTIBLE_CONFIG.MIN_PATTERNS_BETWEEN_HEARTS;
    const canSpawnWings =
      canSpawnReward &&
      this.patternsSinceWings >= COLLECTIBLE_CONFIG.MIN_PATTERNS_BETWEEN_WINGS;

    const isRewardAllowed = (p: ObstaclePattern): boolean => {
      const collectibles = p.collectibles;
      if (!collectibles || collectibles.length === 0) {
        return true;
      }
      if (!canSpawnReward) {
        return false;
      }
      if (!canSpawnHeart && collectibles.some((c) => c.type === 'HEART')) {
        return false;
      }
      if (!canSpawnWings && collectibles.some((c) => c.type === 'WINGS')) {
        return false;
      }
      return true;
    };

    const allowedPool = this.getSpeedAllowedPool(this.actionPatterns);

    const strict = allowedPool.filter((p) => {
      if (this.recentIds.includes(p.id)) {
        return false;
      }
      if (this.lastIntensity === 'HIGH' && p.intensity === 'HIGH') {
        return false;
      }
      if (!isRewardAllowed(p)) {
        return false;
      }
      return true;
    });

    if (strict.length > 0) {
      return strict;
    }

    const relaxedHistory = allowedPool.filter((p) => {
      if (p.id === this.lastPatternId) {
        return false;
      }
      if (this.lastIntensity === 'HIGH' && p.intensity === 'HIGH') {
        return false;
      }
      if (!isRewardAllowed(p)) {
        return false;
      }
      return true;
    });

    if (relaxedHistory.length > 0) {
      return relaxedHistory;
    }

    const nonConsecutive = allowedPool.filter((p) => p.id !== this.lastPatternId);
    return nonConsecutive.length > 0 ? nonConsecutive : allowedPool;
  }

  private pickWeighted(candidates: readonly ObstaclePattern[]): ObstaclePattern {
    if (candidates.length === 1) {
      return candidates[0] as ObstaclePattern;
    }

    let totalWeight = 0;
    const weights = new Array<number>(candidates.length);

    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i] as ObstaclePattern;
      const w = this.computeWeight(candidate);
      weights[i] = w;
      totalWeight += w;
    }

    if (totalWeight <= 0) {
      const fallbackIndex = Math.floor(this.random() * candidates.length);
      return candidates[fallbackIndex] as ObstaclePattern;
    }

    let threshold = this.random() * totalWeight;
    for (let i = 0; i < candidates.length; i++) {
      threshold -= weights[i] as number;
      if (threshold <= 0) {
        return candidates[i] as ObstaclePattern;
      }
    }

    return candidates[candidates.length - 1] as ObstaclePattern;
  }

  private computeWeight(pattern: ObstaclePattern): number {
    let weight = (pattern.weight ?? 1) * CATEGORY_BASE_WEIGHTS[pattern.category];

    if (this.difficultyManager) {
      const dw = this.difficultyManager.getPatternWeights();
      weight *= dw.categoryWeights[pattern.category];
      weight *= dw.intensityWeights[pattern.intensity];
      if (pattern.platforms.length > 0) {
        weight *= dw.elevatedBonus;
      }
      if (pattern.gaps && pattern.gaps.length > 0) {
        weight *= dw.gapBonus;
      }
    }

    // Favor under-used patterns over long runs without forcing a deterministic cycle.
    const count = this.selectionCounts.get(pattern.id) ?? 0;
    weight /= 1 + count * 0.25;

    // Softly discourage repeating the same category back-to-back while avoiding rigid alternation.
    const lastCategory = this.recentCategories[this.recentCategories.length - 1];
    if (pattern.category === lastCategory) {
      weight *= 0.22;
    } else if (this.recentCategories.includes(pattern.category)) {
      weight *= 0.6;
    } else {
      weight *= 1.25;
    }

    // Balance opening dimension if two consecutive patterns opened on the same dimension.
    const leadDimension = this.getLeadDimension(pattern);
    const len = this.recentLeadDimensions.length;
    if (
      leadDimension !== 'NEUTRAL' &&
      len >= 2 &&
      this.recentLeadDimensions[len - 1] === leadDimension &&
      this.recentLeadDimensions[len - 2] === leadDimension
    ) {
      weight *= 0.45;
    }

    return weight;
  }

  private getLeadDimension(pattern: ObstaclePattern): LeadDimension {
    let earliestOffset = Infinity;
    let lead: LeadDimension = 'NEUTRAL';

    for (const h of pattern.hazards) {
      const hDim: HazardDimension = h.dimension;
      if (hDim !== 'SHARED' && h.offsetX < earliestOffset) {
        earliestOffset = h.offsetX;
        lead = hDim;
      }
    }

    for (const p of pattern.platforms) {
      if (p.offsetX < earliestOffset) {
        earliestOffset = p.offsetX;
        lead = p.dimension;
      }
    }

    return lead;
  }

  private commitSelection(pattern: ObstaclePattern, isRecovery: boolean): ObstaclePattern {
    this.lastPatternId = pattern.id;
    this.lastIntensity = pattern.intensity;
    this.lastPatternWasRecovery = isRecovery;
    this.selectionCounts.set(pattern.id, (this.selectionCounts.get(pattern.id) ?? 0) + 1);

    const hasReward = Boolean(pattern.collectibles && pattern.collectibles.length > 0);
    const hasHeart = Boolean(pattern.collectibles?.some((c) => c.type === 'HEART'));
    const hasWings = Boolean(pattern.collectibles?.some((c) => c.type === 'WINGS'));

    if (isRecovery) {
      this.lastRecoveryId = pattern.id;
      this.patternsSinceRecovery = 0;
      this.patternsSinceReward += 1;
      this.patternsSinceHeart += 1;
      this.patternsSinceWings += 1;
      this.nextRecoveryThreshold = this.pickRecoveryThreshold();
    } else {
      this.patternsSinceRecovery += 1;
      this.patternsSinceReward = hasReward ? 0 : this.patternsSinceReward + 1;
      this.patternsSinceHeart = hasHeart ? 0 : this.patternsSinceHeart + 1;
      this.patternsSinceWings = hasWings ? 0 : this.patternsSinceWings + 1;

      this.recentIds.push(pattern.id);
      if (this.recentIds.length > RECENT_ID_WINDOW) {
        this.recentIds.shift();
      }

      this.recentCategories.push(pattern.category);
      if (this.recentCategories.length > RECENT_CATEGORY_WINDOW) {
        this.recentCategories.shift();
      }

      this.recentLeadDimensions.push(this.getLeadDimension(pattern));
      if (this.recentLeadDimensions.length > 3) {
        this.recentLeadDimensions.shift();
      }
    }

    return this.difficultyManager
      ? resolvePatternGeometryForSpeed(pattern, this.difficultyManager.getScrollSpeed())
      : pattern;
  }

  private pickRecoveryThreshold(): number {
    const weights = this.difficultyManager?.getPatternWeights();
    const min = weights?.recoveryMinInterval ?? SPAWN_CONFIG.BREATHING_INTERVAL_MIN;
    const max = weights?.recoveryMaxInterval ?? SPAWN_CONFIG.BREATHING_INTERVAL_MAX;
    return min + Math.floor(this.random() * (max - min + 1));
  }

  /** Mulberry32 deterministic PRNG in [0, 1). */
  private random(): number {
    this.rngState = (this.rngState + 0x6d2b79f5) | 0;
    let t = Math.imul(this.rngState ^ (this.rngState >>> 15), 1 | this.rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}
