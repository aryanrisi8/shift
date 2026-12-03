import {
  DIFFICULTY_CONFIG,
  SPAWN_CONFIG,
  type DifficultyPhase,
} from '../config/constants';
import {
  OBSTACLE_PATTERNS,
  type ObstaclePattern,
  type PatternCategory,
  type PatternIntensity,
} from '../config/patterns';
import {
  PRECOMPUTED_BLOCKED_PATTERNS_BY_SPEED,
  isPrecomputedMatrixValid,
} from '../config/precomputedSpeedFairness';
import { resolvePatternGeometryForSpeed } from '../config/patternGeometry';
import {
  evaluatePatternRouteAtSpeed,
  isPatternCollectibleFairAtSpeed,
} from './PatternRouteEvaluator';

export interface DifficultyPatternWeights {
  categoryWeights: Record<PatternCategory, number>;
  intensityWeights: Record<PatternIntensity, number>;
  elevatedBonus: number;
  gapBonus: number;
  recoveryMinInterval: number;
  recoveryMaxInterval: number;
  earlyRecoveryChance: number;
}

export interface DifficultyTransitionResult {
  previousPhase: DifficultyPhase;
  currentPhase: DifficultyPhase;
  phaseChanged: boolean;
}

export interface DifficultySnapshot {
  distanceMetres: number;
  phase: DifficultyPhase;
  scrollSpeed: number;
  difficultyMultiplier: number;
  effectivePatternGapPx: number;
  weights: DifficultyPatternWeights;
}

export interface DifficultyManagerOptions {
  usePrecomputedSeed?: boolean;
}

export interface DifficultyPerfMetrics {
  quantizedSpeed: number;
  precomputedSeeded: boolean;
  routeEvaluations: number;
  cacheHits: number;
  cacheMisses: number;
  poolCacheHits: number;
  poolCacheMisses: number;
  lastRouteEvalMs: number;
  totalRouteEvalMs: number;
  lastPoolRebuildMs: number;
}

interface WeightAnchor {
  distanceMetres: number;
  categoryWeights: Record<PatternCategory, number>;
  intensityWeights: Record<PatternIntensity, number>;
  elevatedBonus: number;
  gapBonus: number;
  recoveryMinInterval: number;
  recoveryMaxInterval: number;
  earlyRecoveryChance: number;
}

const WEIGHT_ANCHORS: readonly WeightAnchor[] = [
  {
    distanceMetres: 0,
    categoryWeights: { JUMP: 1.35, SWITCH: 1.25, COMBINATION: 0.45, RECOVERY: 1.0 },
    intensityWeights: { LOW: 1.85, MEDIUM: 0.85, HIGH: 0.12 },
    elevatedBonus: 0.85,
    gapBonus: 0.7,
    recoveryMinInterval: 4,
    recoveryMaxInterval: 7,
    earlyRecoveryChance: 0.3,
  },
  {
    distanceMetres: 500,
    categoryWeights: { JUMP: 1.0, SWITCH: 1.0, COMBINATION: 1.15, RECOVERY: 1.0 },
    intensityWeights: { LOW: 1.15, MEDIUM: 1.25, HIGH: 0.55 },
    elevatedBonus: 1.15,
    gapBonus: 1.05,
    recoveryMinInterval: 5,
    recoveryMaxInterval: 9,
    earlyRecoveryChance: 0.2,
  },
  {
    distanceMetres: 1500,
    categoryWeights: { JUMP: 0.82, SWITCH: 0.85, COMBINATION: 1.55, RECOVERY: 1.0 },
    intensityWeights: { LOW: 0.62, MEDIUM: 1.3, HIGH: 1.12 },
    elevatedBonus: 1.28,
    gapBonus: 1.25,
    recoveryMinInterval: 6,
    recoveryMaxInterval: 11,
    earlyRecoveryChance: 0.15,
  },
  {
    distanceMetres: 3000,
    categoryWeights: { JUMP: 0.8, SWITCH: 0.82, COMBINATION: 1.75, RECOVERY: 1.0 },
    intensityWeights: { LOW: 0.42, MEDIUM: 1.15, HIGH: 1.38 },
    elevatedBonus: 1.35,
    gapBonus: 1.3,
    recoveryMinInterval: 7,
    recoveryMaxInterval: 13,
    earlyRecoveryChance: 0.12,
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function nowMs(): number {
  const perf = globalThis.performance;
  return perf ? perf.now() : Date.now();
}

const sharedSpeedAllowanceCache = new Map<number, Map<string, boolean>>();
let sharedCacheSeeded = false;

export function clearGlobalDifficultySpeedCache(): void {
  sharedSpeedAllowanceCache.clear();
  sharedCacheSeeded = false;
}

export class DifficultyManager {
  private distanceMetres = 0;
  private phase: DifficultyPhase = 'LEARNING';
  private scrollSpeed: number = DIFFICULTY_CONFIG.BASE_SCROLL_SPEED;
  private weights: DifficultyPatternWeights;
  private initialized = false;
  private readonly usePrecomputedSeed: boolean;
  private readonly speedAllowanceCache: Map<number, Map<string, boolean>>;
  private readonly poolCache = new Map<
    readonly ObstaclePattern[],
    { quantizedSpeed: number; allowed: readonly ObstaclePattern[] }
  >();

  private routeEvaluations = 0;
  private cacheHits = 0;
  private cacheMisses = 0;
  private poolCacheHits = 0;
  private poolCacheMisses = 0;
  private lastRouteEvalMs = 0;
  private totalRouteEvalMs = 0;
  private lastPoolRebuildMs = 0;

  constructor(
    initialDistanceMetres = 0,
    options: DifficultyManagerOptions = {}
  ) {
    this.usePrecomputedSeed = options.usePrecomputedSeed ?? true;
    this.speedAllowanceCache = this.usePrecomputedSeed
      ? sharedSpeedAllowanceCache
      : new Map<number, Map<string, boolean>>();
    if (this.usePrecomputedSeed) {
      this.ensurePrecomputedCacheSeeded();
    }
    this.weights = DifficultyManager.computeWeightsForDistance(0);
    this.updateFromDistance(initialDistanceMetres, true);
  }

  private ensurePrecomputedCacheSeeded(): void {
    if (sharedCacheSeeded || !isPrecomputedMatrixValid()) {
      return;
    }

    for (
      let speed = DIFFICULTY_CONFIG.BASE_SCROLL_SPEED;
      speed <= DIFFICULTY_CONFIG.MAX_SCROLL_SPEED;
      speed += DIFFICULTY_CONFIG.SPEED_QUANTIZE_STEP
    ) {
      const blockedIds = new Set(PRECOMPUTED_BLOCKED_PATTERNS_BY_SPEED[speed] ?? []);
      const mapForSpeed = new Map<string, boolean>();
      for (let i = 0; i < OBSTACLE_PATTERNS.length; i += 1) {
        const pattern = OBSTACLE_PATTERNS[i]!;
        mapForSpeed.set(pattern.id, !blockedIds.has(pattern.id));
      }
      sharedSpeedAllowanceCache.set(speed, mapForSpeed);
    }

    sharedCacheSeeded = true;
  }

  public static resolvePhase(distanceMetres: number): DifficultyPhase {
    const thresholds = DIFFICULTY_CONFIG.PHASE_THRESHOLDS_METRES;
    if (distanceMetres >= thresholds.MASTERY) {
      return 'MASTERY';
    }
    if (distanceMetres >= thresholds.CHALLENGING) {
      return 'CHALLENGING';
    }
    if (distanceMetres >= thresholds.BUILDING) {
      return 'BUILDING';
    }
    return 'LEARNING';
  }

  public static computeScrollSpeedForDistance(distanceMetres: number): number {
    const safeDistance = Number.isFinite(distanceMetres) ? Math.max(0, distanceMetres) : 0;
    const points = DIFFICULTY_CONFIG.SPEED_CURVE_POINTS;

    const first = points[0]!;
    if (safeDistance <= first.distanceMetres) {
      return first.speed;
    }

    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1]!;
      const next = points[i]!;
      if (safeDistance <= next.distanceMetres) {
        const span = next.distanceMetres - prev.distanceMetres;
        const t = span > 0 ? (safeDistance - prev.distanceMetres) / span : 1;
        return Math.min(DIFFICULTY_CONFIG.MAX_SCROLL_SPEED, lerp(prev.speed, next.speed, t));
      }
    }

    return Math.min(
      DIFFICULTY_CONFIG.MAX_SCROLL_SPEED,
      points[points.length - 1]!.speed
    );
  }

  public static computeWeightsForDistance(distanceMetres: number): DifficultyPatternWeights {
    const d = Number.isFinite(distanceMetres) ? Math.max(0, distanceMetres) : 0;
    const lastAnchor = WEIGHT_ANCHORS[WEIGHT_ANCHORS.length - 1]!;
    let a = WEIGHT_ANCHORS[0]!;
    let b = a;
    let t = 0;

    if (d >= lastAnchor.distanceMetres) {
      a = lastAnchor;
      b = lastAnchor;
      t = 0;
    } else {
      for (let i = 1; i < WEIGHT_ANCHORS.length; i += 1) {
        const prev = WEIGHT_ANCHORS[i - 1]!;
        const next = WEIGHT_ANCHORS[i]!;
        if (d <= next.distanceMetres) {
          a = prev;
          b = next;
          const span = next.distanceMetres - prev.distanceMetres;
          t = span > 0 ? (d - prev.distanceMetres) / span : 0;
          break;
        }
      }
    }

    const recoveryMin = Math.round(lerp(a.recoveryMinInterval, b.recoveryMinInterval, t));
    const recoveryMax = Math.max(
      recoveryMin + 1,
      Math.round(lerp(a.recoveryMaxInterval, b.recoveryMaxInterval, t))
    );

    return {
      categoryWeights: {
        JUMP: lerp(a.categoryWeights.JUMP, b.categoryWeights.JUMP, t),
        SWITCH: lerp(a.categoryWeights.SWITCH, b.categoryWeights.SWITCH, t),
        COMBINATION: lerp(a.categoryWeights.COMBINATION, b.categoryWeights.COMBINATION, t),
        RECOVERY: lerp(a.categoryWeights.RECOVERY, b.categoryWeights.RECOVERY, t),
      },
      intensityWeights: {
        LOW: lerp(a.intensityWeights.LOW, b.intensityWeights.LOW, t),
        MEDIUM: lerp(a.intensityWeights.MEDIUM, b.intensityWeights.MEDIUM, t),
        HIGH: lerp(a.intensityWeights.HIGH, b.intensityWeights.HIGH, t),
      },
      elevatedBonus: lerp(a.elevatedBonus, b.elevatedBonus, t),
      gapBonus: lerp(a.gapBonus, b.gapBonus, t),
      recoveryMinInterval: recoveryMin,
      recoveryMaxInterval: recoveryMax,
      earlyRecoveryChance: lerp(a.earlyRecoveryChance, b.earlyRecoveryChance, t),
    };
  }

  public updateFromDistance(
    distanceMetres: number,
    allowDecrease = false
  ): DifficultyTransitionResult {
    const previousPhase = this.phase;
    const clamped = Number.isFinite(distanceMetres) ? Math.max(0, distanceMetres) : 0;
    const nextDistance = allowDecrease
      ? clamped
      : Math.max(this.distanceMetres, clamped);

    if (this.initialized && nextDistance === this.distanceMetres) {
      return {
        previousPhase,
        currentPhase: this.phase,
        phaseChanged: false,
      };
    }

    this.initialized = true;
    this.distanceMetres = nextDistance;
    this.phase = DifficultyManager.resolvePhase(nextDistance);
    this.scrollSpeed = DifficultyManager.computeScrollSpeedForDistance(nextDistance);
    this.weights = DifficultyManager.computeWeightsForDistance(nextDistance);

    return {
      previousPhase,
      currentPhase: this.phase,
      phaseChanged: previousPhase !== this.phase,
    };
  }

  public reset(): void {
    this.distanceMetres = 0;
    this.phase = 'LEARNING';
    this.scrollSpeed = DIFFICULTY_CONFIG.BASE_SCROLL_SPEED;
    this.weights = DifficultyManager.computeWeightsForDistance(0);
    this.initialized = true;
    this.poolCache.clear();
  }

  public quantizeSpeed(speed: number = this.scrollSpeed): number {
    return Math.max(
      DIFFICULTY_CONFIG.BASE_SCROLL_SPEED,
      Math.min(
        DIFFICULTY_CONFIG.MAX_SCROLL_SPEED,
        Math.ceil(speed / DIFFICULTY_CONFIG.SPEED_QUANTIZE_STEP) *
          DIFFICULTY_CONFIG.SPEED_QUANTIZE_STEP
      )
    );
  }

  public getDistanceMetres(): number {
    return this.distanceMetres;
  }

  public getPhase(): DifficultyPhase {
    return this.phase;
  }

  public getScrollSpeed(): number {
    return this.scrollSpeed;
  }

  public getDifficultyMultiplier(): number {
    return this.scrollSpeed / DIFFICULTY_CONFIG.BASE_SCROLL_SPEED;
  }

  public getEffectivePatternGapPx(speed: number = this.scrollSpeed): number {
    return Math.max(
      SPAWN_CONFIG.MIN_PATTERN_GAP_PX,
      Math.round(speed * DIFFICULTY_CONFIG.MIN_PATTERN_GAP_TIME_SEC)
    );
  }

  public getPatternWeights(): DifficultyPatternWeights {
    return this.weights;
  }

  public getAllowedPatterns(
    source: readonly ObstaclePattern[],
    speed: number = this.scrollSpeed
  ): readonly ObstaclePattern[] {
    const quantizedSpeed = this.quantizeSpeed(speed);
    const cached = this.poolCache.get(source);
    if (cached && cached.quantizedSpeed === quantizedSpeed) {
      this.poolCacheHits += 1;
      return cached.allowed;
    }

    this.poolCacheMisses += 1;
    const startedAt = nowMs();
    const allowedList: ObstaclePattern[] = [];
    for (let i = 0; i < source.length; i += 1) {
      const pattern = source[i]!;
      if (this.isPatternAllowedAtSpeed(pattern, quantizedSpeed)) {
        allowedList.push(pattern);
      }
    }
    const allowed = allowedList.length > 0 ? allowedList : source;
    this.poolCache.set(source, { quantizedSpeed, allowed });
    this.lastPoolRebuildMs = nowMs() - startedAt;
    return allowed;
  }

  public isPatternAllowedAtSpeed(
    pattern: ObstaclePattern,
    speed: number = this.scrollSpeed
  ): boolean {
    const quantizedSpeed = this.quantizeSpeed(speed);

    let cacheForSpeed = this.speedAllowanceCache.get(quantizedSpeed);
    if (!cacheForSpeed) {
      cacheForSpeed = new Map<string, boolean>();
      this.speedAllowanceCache.set(quantizedSpeed, cacheForSpeed);
    }

    const cached = cacheForSpeed.get(pattern.id);
    if (cached !== undefined) {
      this.cacheHits += 1;
      return cached;
    }

    this.cacheMisses += 1;
    this.routeEvaluations += 1;
    const evalStart = nowMs();
    const resolvedPattern = resolvePatternGeometryForSpeed(pattern, quantizedSpeed);
    const routeResult = evaluatePatternRouteAtSpeed(resolvedPattern, {
      scrollSpeed: quantizedSpeed,
      hazardMarginPx: 5,
      extraCooldownMs: 45,
      minDwellSteps: 3,
      edgeMarginPx: 6,
    });
    const collectibleSafe = isPatternCollectibleFairAtSpeed(resolvedPattern, quantizedSpeed);
    const elapsedMs = nowMs() - evalStart;
    this.lastRouteEvalMs = elapsedMs;
    this.totalRouteEvalMs += elapsedMs;
    const allowed = routeResult.passable && collectibleSafe;

    cacheForSpeed.set(pattern.id, allowed);
    return allowed;
  }

  public getPerfMetrics(): DifficultyPerfMetrics {
    return {
      quantizedSpeed: this.quantizeSpeed(this.scrollSpeed),
      precomputedSeeded: this.usePrecomputedSeed && sharedCacheSeeded,
      routeEvaluations: this.routeEvaluations,
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      poolCacheHits: this.poolCacheHits,
      poolCacheMisses: this.poolCacheMisses,
      lastRouteEvalMs: Number(this.lastRouteEvalMs.toFixed(2)),
      totalRouteEvalMs: Number(this.totalRouteEvalMs.toFixed(2)),
      lastPoolRebuildMs: Number(this.lastPoolRebuildMs.toFixed(2)),
    };
  }

  public getDebugSnapshot(): DifficultySnapshot {
    return {
      distanceMetres: Math.floor(this.distanceMetres),
      phase: this.phase,
      scrollSpeed: Number(this.scrollSpeed.toFixed(1)),
      difficultyMultiplier: Number(this.getDifficultyMultiplier().toFixed(2)),
      effectivePatternGapPx: this.getEffectivePatternGapPx(),
      weights: this.weights,
    };
  }
}
