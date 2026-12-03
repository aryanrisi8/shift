import {
  DIFFICULTY_CONFIG,
  DIMENSION_CONFIG,
  HAZARD_FORMATIONS,
  PHYSICS_CONFIG,
  PLAYER_CONFIG,
  WORLD_CONFIG,
} from './constants';
import {
  PRECISION_UNSCALED_SHORT_PLATFORM_IDS,
  PRECISION_UNSCALED_SHORT_STRIP_IDS,
  SCALED_GAP_PATTERN_IDS,
  SEQUENCE_EXTENDED_PLATFORM_IDS,
  SPEED_GEOMETRY_TARGETS,
} from './patternGeometry';
import { OBSTACLE_PATTERNS, type ObstaclePattern } from './patterns';

export const PRECOMPUTED_SPEED_FAIRNESS_META = {
  patternCount: 156,
  baseScrollSpeed: 340,
  maxScrollSpeed: 440,
  speedQuantizeStep: 10,
  signature: '54109e68',
} as const;

export const PRECOMPUTED_BLOCKED_PATTERNS_BY_SPEED: Readonly<
  Record<number, readonly string[]>
> = {
  340: [],
  350: [],
  360: [],
  370: [],
  380: [],
  390: [],
  400: [],
  410: [],
  420: [],
  430: [],
  440: [],
};

function hashText(hash: number, text: string): number {
  let h = hash >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

function hashNum(hash: number, value: number): number {
  let h = hash >>> 0;
  h ^= Math.round(value * 1000) | 0;
  h = Math.imul(h, 0x01000193) >>> 0;
  return h;
}

export function computeFairnessSignature(
  patterns: readonly ObstaclePattern[] = OBSTACLE_PATTERNS
): string {
  let h = 0x811c9dc5;

  h = hashNum(h, DIFFICULTY_CONFIG.BASE_SCROLL_SPEED);
  h = hashNum(h, DIFFICULTY_CONFIG.MAX_SCROLL_SPEED);
  h = hashNum(h, DIFFICULTY_CONFIG.SPEED_QUANTIZE_STEP);
  h = hashNum(h, PHYSICS_CONFIG.GRAVITY_Y);
  h = hashNum(h, PLAYER_CONFIG.WIDTH);
  h = hashNum(h, PLAYER_CONFIG.HEIGHT);
  h = hashNum(h, PLAYER_CONFIG.JUMP_VELOCITY);
  h = hashNum(h, WORLD_CONFIG.GROUND_Y);
  h = hashNum(h, DIMENSION_CONFIG.PLATFORM_HEIGHT);
  h = hashNum(h, DIMENSION_CONFIG.HAZARD_HEIGHT);
  h = hashNum(h, DIMENSION_CONFIG.HAZARD_HITBOX_WIDTH);
  h = hashNum(h, DIMENSION_CONFIG.SWITCH_COOLDOWN_MS);
  h = hashNum(h, HAZARD_FORMATIONS.SINGLE);
  h = hashNum(h, HAZARD_FORMATIONS.SHORT_STRIP);
  h = hashNum(h, HAZARD_FORMATIONS.MEDIUM_STRIP);
  h = hashNum(h, HAZARD_FORMATIONS.LONG_STRIP);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.pivotSpeed);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.shortPlatformAtPivot);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.mediumPlatformAtPivot);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.longPlatformAtPivot);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.shortPlatformAtMax);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.mediumPlatformAtMax);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.longPlatformAtMax);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.extendedShortPlatformAtMax);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.extendedMediumPlatformAtMax);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.extendedLongPlatformAtMax);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.shortStripScaleAtMax);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.mediumStripScaleAtMax);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.longStripScaleAtMax);
  h = hashNum(h, SPEED_GEOMETRY_TARGETS.selectedGapScaleAtMax);
  for (const id of PRECISION_UNSCALED_SHORT_PLATFORM_IDS) h = hashText(h, id);
  for (const id of PRECISION_UNSCALED_SHORT_STRIP_IDS) h = hashText(h, id);
  for (const id of SCALED_GAP_PATTERN_IDS) h = hashText(h, id);
  for (const id of SEQUENCE_EXTENDED_PLATFORM_IDS) h = hashText(h, id);
  h = hashNum(h, patterns.length);

  for (const p of patterns) {
    h = hashText(h, p.id);
    h = hashNum(h, p.width);
    for (const plt of p.platforms) {
      h = hashNum(h, plt.offsetX);
      h = hashNum(h, plt.topOffsetFromGround);
      h = hashNum(h, plt.width);
      h = hashText(h, plt.dimension);
    }
    for (const haz of p.hazards) {
      h = hashNum(h, haz.offsetX);
      h = hashNum(h, haz.bottomOffsetFromGround);
      h = hashText(h, haz.dimension);
      h = hashText(h, haz.formation ?? 'SINGLE');
      h = hashNum(h, haz.platformIndex ?? -1);
    }
    if (p.gaps) {
      for (const gap of p.gaps) {
        h = hashNum(h, gap.offsetX);
        h = hashNum(h, gap.width);
      }
    }
    if (p.collectibles) {
      for (const col of p.collectibles) {
        h = hashNum(h, col.offsetX);
        h = hashNum(h, col.heightAboveSurface);
        h = hashText(h, col.type);
        h = hashNum(h, col.platformIndex ?? -1);
        h = hashNum(h, col.spawnChance ?? 1);
      }
    }
  }

  return (h >>> 0).toString(16).padStart(8, '0');
}

export function isPrecomputedMatrixValid(
  patterns: readonly ObstaclePattern[] = OBSTACLE_PATTERNS
): boolean {
  if (
    patterns.length !== PRECOMPUTED_SPEED_FAIRNESS_META.patternCount ||
    DIFFICULTY_CONFIG.BASE_SCROLL_SPEED !==
      PRECOMPUTED_SPEED_FAIRNESS_META.baseScrollSpeed ||
    DIFFICULTY_CONFIG.MAX_SCROLL_SPEED !==
      PRECOMPUTED_SPEED_FAIRNESS_META.maxScrollSpeed ||
    DIFFICULTY_CONFIG.SPEED_QUANTIZE_STEP !==
      PRECOMPUTED_SPEED_FAIRNESS_META.speedQuantizeStep
  ) {
    return false;
  }

  for (
    let speed = PRECOMPUTED_SPEED_FAIRNESS_META.baseScrollSpeed;
    speed <= PRECOMPUTED_SPEED_FAIRNESS_META.maxScrollSpeed;
    speed += PRECOMPUTED_SPEED_FAIRNESS_META.speedQuantizeStep
  ) {
    if (!PRECOMPUTED_BLOCKED_PATTERNS_BY_SPEED[speed]) {
      return false;
    }
  }

  return computeFairnessSignature(patterns) === PRECOMPUTED_SPEED_FAIRNESS_META.signature;
}
