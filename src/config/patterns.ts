import {
  HAZARD_FORMATIONS,
  PLATFORM_ELEVATIONS,
  PLATFORM_WIDTHS,
  type CollectibleType,
  type Dimension,
  type HazardDimension,
} from './constants';

export type PatternCategory = 'JUMP' | 'SWITCH' | 'COMBINATION' | 'RECOVERY';
export type PatternIntensity = 'LOW' | 'MEDIUM' | 'HIGH';
export type PlatformSize = keyof typeof PLATFORM_WIDTHS;
export type HazardFormation = keyof typeof HAZARD_FORMATIONS;

export interface PlatformPlacement {
  /** Left edge offset in pixels relative to the pattern origin X. */
  offsetX: number;
  /** Height of platform top surface above the common ground surface (px). */
  topOffsetFromGround: number;
  width: number;
  dimension: Dimension;
}

export interface HazardPlacement {
  /**
   * Left edge offset in pixels relative to the pattern origin X,
   * or relative to the host platform's left edge when `platformIndex` is set.
   */
  offsetX: number;
  /** Height of hazard base above the common ground surface (px). Ignored when `platformIndex` is set. */
  bottomOffsetFromGround: number;
  dimension: HazardDimension;
  /** Spike strip formation width preset (defaults to 'SINGLE' = 36px). */
  formation?: HazardFormation;
  /** Optional resolved pixel width override (used by speed-responsive geometry). */
  width?: number;
  /** Optional index into `pattern.platforms` to mount this hazard on top of that platform. */
  platformIndex?: number;
}

export interface GroundGapPlacement {
  /** Left edge offset in pixels relative to the pattern origin X. */
  offsetX: number;
  /** Missing floor span in pixels. */
  width: number;
}

export interface CollectiblePlacement {
  /** Left offset X relative to pattern origin (or host platform left edge if `platformIndex` is set). */
  offsetX: number;
  /** Center height in px above the ground surface (or above host platform top if `platformIndex` is set). */
  heightAboveSurface: number;
  type: CollectibleType;
  /** Optional index into `pattern.platforms` when positioned above an elevated platform. */
  platformIndex?: number;
  /** Optional spawn roll probability in [0, 1] (defaults to 1 when cooldown passes). */
  spawnChance?: number;
}

export interface ObstaclePattern {
  id: string;
  name: string;
  category: PatternCategory;
  intensity: PatternIntensity;
  width: number;
  platforms: readonly PlatformPlacement[];
  hazards: readonly HazardPlacement[];
  gaps?: readonly GroundGapPlacement[];
  collectibles?: readonly CollectiblePlacement[];
  weight?: number;
}

const SHORT = PLATFORM_WIDTHS.SHORT; // 96 px
const MED = PLATFORM_WIDTHS.MEDIUM; // 192 px
const LONG = PLATFORM_WIDTHS.LONG; // 384 px

const LOW = PLATFORM_ELEVATIONS.LOW; // 60 px
const MID = PLATFORM_ELEVATIONS.MID; // 96 px
const HIGH = PLATFORM_ELEVATIONS.HIGH; // 136 px
const SKY = PLATFORM_ELEVATIONS.SKY; // 180 px
const APEX = PLATFORM_ELEVATIONS.APEX; // 224 px

/**
 * 120 rebalanced, fairness-verified procedural patterns:
 * - JUMP: 36 (30%)
 * - SWITCH: 30 (25%)
 * - COMBINATION: 42 (35%)
 * - RECOVERY: 12 (10%)
 */
export const OBSTACLE_PATTERNS: readonly ObstaclePattern[] = [
  // =========================================================================
  // A. JUMP-FOCUSED PATTERNS (36 = 30%)
  // Switching dimensions does NOT solve these; jumping is required.
  // =========================================================================
  {
    id: 'jump-shared-single-early',
    name: 'Shared Single Spike',
    category: 'JUMP',
    intensity: 'LOW',
    width: 150,
    platforms: [],
    hazards: [{ offsetX: 36, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' }],
  },
  {
    id: 'jump-shared-single-delayed',
    name: 'Delayed Shared Single Spike',
    category: 'JUMP',
    intensity: 'LOW',
    width: 210,
    platforms: [],
    hazards: [{ offsetX: 96, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' }],
  },
  {
    id: 'jump-shared-short-strip',
    name: 'Shared Short Strip Leap',
    category: 'JUMP',
    intensity: 'LOW',
    width: 190,
    platforms: [],
    hazards: [{ offsetX: 32, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' }],
  },
  {
    id: 'jump-shared-short-strip-late',
    name: 'Delayed Shared Short Strip',
    category: 'JUMP',
    intensity: 'LOW',
    width: 240,
    platforms: [],
    hazards: [{ offsetX: 84, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' }],
  },
  {
    id: 'jump-shared-medium-strip',
    name: 'Shared Medium Strip Timed Jump',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 240,
    platforms: [],
    hazards: [{ offsetX: 30, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'MEDIUM_STRIP' }],
  },
  {
    id: 'jump-shared-medium-strip-late',
    name: 'Delayed Shared Medium Strip',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 290,
    platforms: [],
    hazards: [{ offsetX: 80, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'MEDIUM_STRIP' }],
  },
  {
    id: 'jump-paired-bo-cluster',
    name: 'Close Blue-Orange Jump Pair',
    category: 'JUMP',
    intensity: 'LOW',
    width: 215,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SINGLE' },
      { offsetX: 112, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-paired-ob-cluster',
    name: 'Close Orange-Blue Jump Pair',
    category: 'JUMP',
    intensity: 'LOW',
    width: 215,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SINGLE' },
      { offsetX: 112, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-shared-separated-pair',
    name: 'Shared Separated Twin Spikes',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 230,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 124, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-shared-double-cadence-short',
    name: 'Shared Double Hop Tight',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 400,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 300, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-shared-double-cadence-wide',
    name: 'Shared Double Hop Wide',
    category: 'JUMP',
    intensity: 'LOW',
    width: 470,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 370, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-shared-single-into-short',
    name: 'Shared Single Into Short Strip',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 440,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 308, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'jump-shared-short-into-single',
    name: 'Shared Short Strip Into Single',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 440,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
      { offsetX: 344, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-shared-single-into-medium',
    name: 'Shared Single Into Medium Strip',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 520,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 316, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'MEDIUM_STRIP' },
    ],
  },
  {
    id: 'jump-shared-medium-into-single',
    name: 'Shared Medium Strip Into Single',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 520,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'MEDIUM_STRIP' },
      { offsetX: 418, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-shared-twin-short-strips',
    name: 'Shared Twin Short Strips',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 470,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
      { offsetX: 338, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'jump-shared-triple-rhythm-tight',
    name: 'Shared Triple Rhythm Tight',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 740,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 340, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 656, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-shared-triple-rhythm-varied',
    name: 'Shared Triple Rhythm Varied',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 750,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 324, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
      { offsetX: 654, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-shared-cluster-then-hop',
    name: 'Shared Cluster Plus Hop',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 530,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 112, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 400, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'jump-shared-hop-then-cluster',
    name: 'Shared Hop Plus Cluster',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 530,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
      { offsetX: 344, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 432, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-dual-deck-over-shared-pit',
    name: 'Dual Deck Over Shared Pit',
    category: 'JUMP',
    intensity: 'LOW',
    width: 310,
    platforms: [
      { offsetX: 30, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 30, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 28, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'jump-dual-short-pads-over-shared-pit',
    name: 'Dual Short Pads Over Shared Pit',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 350,
    platforms: [
      { offsetX: 45, topOffsetFromGround: LOW, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 45, topOffsetFromGround: MID, width: SHORT, dimension: 'BLUE' },
      { offsetX: 215, topOffsetFromGround: LOW, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 215, topOffsetFromGround: MID, width: SHORT, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 40, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'jump-dual-long-spiked-deck',
    name: 'Dual Long Skyway With Shared Spike',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 430,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: LONG, dimension: 'BLUE' },
      { offsetX: 20, topOffsetFromGround: MID, width: LONG, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 30, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 168, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 0 },
      { offsetX: 168, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 1 },
    ],
  },
  {
    id: 'jump-dual-long-strip-deck',
    name: 'Dual Long Skyway With Shared Strip',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 430,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: LONG, dimension: 'ORANGE' },
      { offsetX: 20, topOffsetFromGround: MID, width: LONG, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 30, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 152, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP', platformIndex: 0 },
      { offsetX: 152, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP', platformIndex: 1 },
    ],
  },
  {
    id: 'jump-shared-spike-then-high-dual-deck',
    name: 'Shared Spike Into Dual Elevated Climb',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 540,
    platforms: [
      { offsetX: 145, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 145, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
      { offsetX: 410, topOffsetFromGround: HIGH, width: SHORT, dimension: 'BLUE' },
      { offsetX: 410, topOffsetFromGround: SKY, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-dual-sky-cascade',
    name: 'Dual-Dimension Sky Cascade',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 720,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: SHORT, dimension: 'BLUE' },
      { offsetX: 20, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 205, topOffsetFromGround: HIGH, width: MED, dimension: 'BLUE' },
      { offsetX: 205, topOffsetFromGround: SKY, width: MED, dimension: 'ORANGE' },
      { offsetX: 496, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 496, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 170, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'jump-shared-pit-long-bridge',
    name: 'Dual Long Bridge Over Shared Pit',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 440,
    platforms: [
      { offsetX: 30, topOffsetFromGround: LOW, width: LONG, dimension: 'BLUE' },
      { offsetX: 30, topOffsetFromGround: MID, width: LONG, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 96, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'jump-shared-end-spike-deck',
    name: 'Dual End-Spiked Medium Platforms',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 320,
    platforms: [
      { offsetX: 24, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 24, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 28, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 132, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 0 },
      { offsetX: 132, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 1 },
    ],
  },
  {
    id: 'jump-shared-underpass-clear',
    name: 'Shared Strip Under Dual Mid-Low Steps',
    category: 'JUMP',
    intensity: 'LOW',
    width: 500,
    platforms: [
      { offsetX: 24, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 270, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 305, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'jump-shared-stair-with-ground-gap',
    name: 'Elevated Dual Steps Over Shared Strip',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 540,
    platforms: [
      { offsetX: 24, topOffsetFromGround: LOW, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 24, topOffsetFromGround: MID, width: SHORT, dimension: 'BLUE' },
      { offsetX: 230, topOffsetFromGround: HIGH, width: MED, dimension: 'ORANGE' },
      { offsetX: 230, topOffsetFromGround: SKY, width: MED, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 210, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'MEDIUM_STRIP' },
    ],
  },
  {
    id: 'jump-shared-with-trailing-gate',
    name: 'Shared Medium Strip Then Shared Gate',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 560,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'MEDIUM_STRIP' },
      { offsetX: 430, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'jump-shared-quad-mini-hops',
    name: 'Shared Quick Recovery Hops',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 780,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 320, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 660, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'jump-shared-bridge-drop-hop',
    name: 'Dual Deck Drop Into Shared Strip',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 510,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 20, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 320, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'MEDIUM_STRIP' },
    ],
  },
  {
    id: 'jump-shared-paired-into-single',
    name: 'Paired Cluster Then Shared Single',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 490,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SINGLE' },
      { offsetX: 112, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SINGLE' },
      { offsetX: 390, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-shared-single-into-paired',
    name: 'Shared Single Then Paired Cluster',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 490,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 315, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SINGLE' },
      { offsetX: 403, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SINGLE' },
    ],
  },
  {
    id: 'jump-dual-wide-gap-short-pads',
    name: 'Dual Long-Gap Short Stepping Pads',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 580,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: SHORT, dimension: 'BLUE' },
      { offsetX: 20, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 296, topOffsetFromGround: LOW, width: SHORT, dimension: 'BLUE' },
      { offsetX: 296, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 120, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },

  // =========================================================================
  // B. SWITCH-FOCUSED PATTERNS (30 = 25%)
  // Switching changes active threats, platforms, or safe routes.
  // =========================================================================
  {
    id: 'switch-blue-long-barrier',
    name: 'Blue Long Ground Barrier',
    category: 'SWITCH',
    intensity: 'LOW',
    width: 320,
    platforms: [],
    hazards: [{ offsetX: 28, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' }],
  },
  {
    id: 'switch-orange-long-barrier',
    name: 'Orange Long Ground Barrier',
    category: 'SWITCH',
    intensity: 'LOW',
    width: 320,
    platforms: [],
    hazards: [{ offsetX: 28, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' }],
  },
  {
    id: 'switch-blue-barrier-delayed',
    name: 'Delayed Blue Long Barrier',
    category: 'SWITCH',
    intensity: 'LOW',
    width: 370,
    platforms: [],
    hazards: [{ offsetX: 78, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' }],
  },
  {
    id: 'switch-orange-barrier-delayed',
    name: 'Delayed Orange Long Barrier',
    category: 'SWITCH',
    intensity: 'LOW',
    width: 370,
    platforms: [],
    hazards: [{ offsetX: 78, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' }],
  },
  {
    id: 'switch-seq-bo-barriers',
    name: 'Sequential Blue-To-Orange Barriers',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 820,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
      { offsetX: 520, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'switch-seq-ob-barriers',
    name: 'Sequential Orange-To-Blue Barriers',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 820,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
      { offsetX: 520, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'switch-seq-bo-mixed-lengths',
    name: 'Blue Barrier Into Orange Medium Strip',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 710,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
      { offsetX: 510, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'MEDIUM_STRIP' },
    ],
  },
  {
    id: 'switch-seq-ob-mixed-lengths',
    name: 'Orange Barrier Into Blue Medium Strip',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 710,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
      { offsetX: 510, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'MEDIUM_STRIP' },
    ],
  },
  {
    id: 'switch-triple-bob-barriers',
    name: 'Triple Barrier Wave Blue-Orange-Blue',
    category: 'SWITCH',
    intensity: 'HIGH',
    width: 1120,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
      { offsetX: 520, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'MEDIUM_STRIP' },
      { offsetX: 900, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'MEDIUM_STRIP' },
    ],
  },
  {
    id: 'switch-triple-obo-barriers',
    name: 'Triple Barrier Wave Orange-Blue-Orange',
    category: 'SWITCH',
    intensity: 'HIGH',
    width: 1120,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
      { offsetX: 520, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'MEDIUM_STRIP' },
      { offsetX: 900, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'MEDIUM_STRIP' },
    ],
  },
  {
    id: 'switch-quad-cadence-bo',
    name: 'Quad Cadence Switch Blue Lead',
    category: 'SWITCH',
    intensity: 'HIGH',
    width: 980,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SHORT_STRIP' },
      { offsetX: 320, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SHORT_STRIP' },
      { offsetX: 616, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SHORT_STRIP' },
      { offsetX: 912, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SINGLE' },
    ],
  },
  {
    id: 'switch-quad-cadence-ob',
    name: 'Quad Cadence Switch Orange Lead',
    category: 'SWITCH',
    intensity: 'HIGH',
    width: 980,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SHORT_STRIP' },
      { offsetX: 320, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SHORT_STRIP' },
      { offsetX: 616, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SHORT_STRIP' },
      { offsetX: 912, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SINGLE' },
    ],
  },
  {
    id: 'switch-double-blue-then-orange',
    name: 'Double Blue Barriers Then Orange',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 980,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'MEDIUM_STRIP' },
      { offsetX: 390, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
      { offsetX: 880, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'switch-double-orange-then-blue',
    name: 'Double Orange Barriers Then Blue',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 980,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'MEDIUM_STRIP' },
      { offsetX: 390, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
      { offsetX: 880, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'switch-uneven-fast-slow',
    name: 'Uneven Rhythm Blue-Orange-Blue',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 810,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SHORT_STRIP' },
      { offsetX: 310, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'MEDIUM_STRIP' },
      { offsetX: 690, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'switch-uneven-slow-fast',
    name: 'Uneven Rhythm Orange-Blue-Orange',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 810,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'MEDIUM_STRIP' },
      { offsetX: 430, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SHORT_STRIP' },
      { offsetX: 720, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SINGLE' },
    ],
  },
  {
    id: 'switch-blue-deck-safe-vs-orange-floor',
    name: 'Blue Skyway Safe Over Orange Floor Barrier',
    category: 'SWITCH',
    intensity: 'LOW',
    width: 430,
    platforms: [{ offsetX: 24, topOffsetFromGround: MID, width: LONG, dimension: 'BLUE' }],
    hazards: [{ offsetX: 88, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' }],
  },
  {
    id: 'switch-orange-deck-safe-vs-blue-floor',
    name: 'Orange Skyway Safe Over Blue Floor Barrier',
    category: 'SWITCH',
    intensity: 'LOW',
    width: 430,
    platforms: [{ offsetX: 24, topOffsetFromGround: MID, width: LONG, dimension: 'ORANGE' }],
    hazards: [{ offsetX: 88, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' }],
  },
  {
    id: 'switch-cross-dim-blue-safe-route',
    name: 'Blue Deck Safe While Orange Has Dual Threat',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 440,
    platforms: [{ offsetX: 24, topOffsetFromGround: MID, width: LONG, dimension: 'BLUE' }],
    hazards: [
      { offsetX: 90, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SHORT_STRIP', platformIndex: 0 },
      { offsetX: 110, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'switch-cross-dim-orange-safe-route',
    name: 'Orange Deck Safe While Blue Has Dual Threat',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 440,
    platforms: [{ offsetX: 24, topOffsetFromGround: MID, width: LONG, dimension: 'ORANGE' }],
    hazards: [
      { offsetX: 90, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SHORT_STRIP', platformIndex: 0 },
      { offsetX: 110, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'switch-disappearing-blue-trap',
    name: 'Hold Blue To Avoid Orange Floor Trap',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 450,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: LONG, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 90, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'switch-disappearing-orange-trap',
    name: 'Hold Orange To Avoid Blue Floor Trap',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 450,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: LONG, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 90, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'switch-split-bridges-barriers-bo',
    name: 'Split Bridges Over Alternating Barriers',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 790,
    platforms: [
      { offsetX: 20, topOffsetFromGround: MID, width: MED, dimension: 'BLUE' },
      { offsetX: 490, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
      { offsetX: 495, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'switch-split-bridges-barriers-ob',
    name: 'Reversed Split Bridges Over Barriers',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 790,
    platforms: [
      { offsetX: 20, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
      { offsetX: 490, topOffsetFromGround: MID, width: MED, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
      { offsetX: 495, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'switch-alt-routes-blue-high-orange-low',
    name: 'High Blue Path Vs Low Orange Barrier Bypass',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 560,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 270, topOffsetFromGround: HIGH, width: MED, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 240, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'switch-alt-routes-orange-high-blue-low',
    name: 'High Orange Path Vs Low Blue Barrier Bypass',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 560,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'ORANGE' },
      { offsetX: 270, topOffsetFromGround: HIGH, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 240, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'switch-cross-dim-arch-bo',
    name: 'Blue Arch Over Orange Barrier',
    category: 'SWITCH',
    intensity: 'LOW',
    width: 320,
    platforms: [{ offsetX: 40, topOffsetFromGround: MID, width: MED, dimension: 'BLUE' }],
    hazards: [{ offsetX: 24, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' }],
  },
  {
    id: 'switch-cross-dim-arch-ob',
    name: 'Orange Arch Over Blue Barrier',
    category: 'SWITCH',
    intensity: 'LOW',
    width: 320,
    platforms: [{ offsetX: 40, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' }],
    hazards: [{ offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' }],
  },
  {
    id: 'switch-delayed-dual-wave-bo',
    name: 'Staggered Medium-Then-Long Switch',
    category: 'SWITCH',
    intensity: 'HIGH',
    width: 810,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'MEDIUM_STRIP' },
      { offsetX: 460, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'switch-delayed-dual-wave-ob',
    name: 'Staggered Orange-Then-Blue Switch',
    category: 'SWITCH',
    intensity: 'HIGH',
    width: 810,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'MEDIUM_STRIP' },
      { offsetX: 460, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
    ],
  },

  // =========================================================================
  // C. COMBINATION PATTERNS (42 = 35% — HIGHEST PRIORITY)
  // Genuinely require BOTH jumping AND dimension switching.
  // =========================================================================
  {
    id: 'combo-jump-shared-switch-to-orange-pad',
    name: 'Jump Shared Spike, Switch To Orange Pad',
    category: 'COMBINATION',
    intensity: 'LOW',
    width: 470,
    platforms: [{ offsetX: 165, topOffsetFromGround: LOW, width: MED, dimension: 'ORANGE' }],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 160, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-jump-shared-switch-to-blue-pad',
    name: 'Jump Shared Spike, Switch To Blue Pad',
    category: 'COMBINATION',
    intensity: 'LOW',
    width: 470,
    platforms: [{ offsetX: 165, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' }],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 160, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-jump-shared-into-blue-barrier',
    name: 'Jump Shared Spike + Mid-Air Switch Past Blue Barrier',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 580,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
      { offsetX: 300, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-jump-shared-into-orange-barrier',
    name: 'Jump Shared Spike + Mid-Air Switch Past Orange Barrier',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 580,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
      { offsetX: 300, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-blue-barrier-then-shared-jump',
    name: 'Switch Past Blue Barrier Then Jump Shared Strip',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 650,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
      { offsetX: 480, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'combo-orange-barrier-then-shared-jump',
    name: 'Switch Past Orange Barrier Then Jump Shared Strip',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 650,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
      { offsetX: 480, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'combo-platform-relay-bo-over-shared',
    name: 'Blue-To-Orange Mid-Air Switch Over Shared Bed',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 520,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 300, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 230, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-platform-relay-ob-over-shared',
    name: 'Orange-To-Blue Mid-Air Switch Over Shared Bed',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 520,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'ORANGE' },
      { offsetX: 300, topOffsetFromGround: MID, width: MED, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 230, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-short-island-switch-bo',
    name: 'Short Island Mid-Air Switch Blue-To-Orange',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 520,
    platforms: [
      { offsetX: 72, topOffsetFromGround: LOW, width: SHORT, dimension: 'BLUE' },
      { offsetX: 275, topOffsetFromGround: HIGH, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 130, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-short-island-switch-ob',
    name: 'Short Island Mid-Air Switch Orange-To-Blue',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 520,
    platforms: [
      { offsetX: 72, topOffsetFromGround: LOW, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 275, topOffsetFromGround: HIGH, width: SHORT, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 130, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-three-tier-bob-over-shared',
    name: 'Three-Tier Alternating Switch Over Shared Floor',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 730,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 280, topOffsetFromGround: HIGH, width: MED, dimension: 'ORANGE' },
      { offsetX: 540, topOffsetFromGround: SKY, width: SHORT, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 390, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-three-tier-obo-over-shared',
    name: 'Reverse Three-Tier Switch Over Shared Floor',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 730,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'ORANGE' },
      { offsetX: 280, topOffsetFromGround: HIGH, width: MED, dimension: 'BLUE' },
      { offsetX: 540, topOffsetFromGround: SKY, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 390, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-apex-climb-over-shared-floor',
    name: 'Sky-To-Apex Climb Over Shared Floor',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 980,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 270, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
      { offsetX: 540, topOffsetFromGround: SKY, width: SHORT, dimension: 'BLUE' },
      { offsetX: 715, topOffsetFromGround: APEX, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 30, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 465, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-alternating-jump-switch-4beat-bo',
    name: 'Four-Beat Jump-Switch Cadence Blue',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 1120,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 280, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
      { offsetX: 740, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
      { offsetX: 1020, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SINGLE' },
    ],
  },
  {
    id: 'combo-alternating-jump-switch-4beat-ob',
    name: 'Four-Beat Jump-Switch Cadence Orange',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 1120,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 280, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
      { offsetX: 740, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
      { offsetX: 1020, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SINGLE' },
    ],
  },
  {
    id: 'combo-blue-deck-shared-spike-into-orange',
    name: 'Spiked Blue Deck Switch To Orange Deck',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 680,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: LONG, dimension: 'BLUE' },
      { offsetX: 470, topOffsetFromGround: HIGH, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 165, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 0 },
      { offsetX: 390, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-orange-deck-shared-spike-into-blue',
    name: 'Spiked Orange Deck Switch To Blue Deck',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 680,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: LONG, dimension: 'ORANGE' },
      { offsetX: 470, topOffsetFromGround: HIGH, width: MED, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 165, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 0 },
      { offsetX: 390, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-timing-window-hold-blue',
    name: 'Hold Blue Over Shared Pit, Then Switch To Orange',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 640,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 315, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 465, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'MEDIUM_STRIP' },
    ],
  },
  {
    id: 'combo-timing-window-hold-orange',
    name: 'Hold Orange Over Shared Pit, Then Switch To Blue',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 640,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'ORANGE' },
      { offsetX: 315, topOffsetFromGround: MID, width: MED, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 465, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'MEDIUM_STRIP' },
    ],
  },
  {
    id: 'combo-cross-dim-guard-on-blue-over-shared',
    name: 'Cross-Dim Guarded Blue Bridge Over Shared Floor',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 440,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: LONG, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 30, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 56, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SHORT_STRIP', platformIndex: 0 },
      { offsetX: 240, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 0 },
    ],
  },
  {
    id: 'combo-cross-dim-guard-on-orange-over-shared',
    name: 'Cross-Dim Guarded Orange Bridge Over Shared Floor',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 440,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: LONG, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 30, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 56, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SHORT_STRIP', platformIndex: 0 },
      { offsetX: 240, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 0 },
    ],
  },
  {
    id: 'combo-jump-shared-switch-land-long-spiked-orange',
    name: 'Leap Shared Spike Into Spiked Long Orange Skyway',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 620,
    platforms: [
      { offsetX: 165, topOffsetFromGround: LOW, width: LONG, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 155, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 170, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 0 },
    ],
  },
  {
    id: 'combo-jump-shared-switch-land-long-spiked-blue',
    name: 'Leap Shared Spike Into Spiked Long Blue Skyway',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 620,
    platforms: [
      { offsetX: 165, topOffsetFromGround: LOW, width: LONG, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 155, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 170, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 0 },
    ],
  },
  {
    id: 'combo-drop-off-deck-into-switch-bo',
    name: 'Shared-Spiked Blue Deck Drop Into Orange Barrier',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 820,
    platforms: [{ offsetX: 20, topOffsetFromGround: LOW, width: LONG, dimension: 'BLUE' }],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 220, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 0 },
      { offsetX: 540, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-drop-off-deck-into-switch-ob',
    name: 'Shared-Spiked Orange Deck Drop Into Blue Barrier',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 820,
    platforms: [{ offsetX: 20, topOffsetFromGround: LOW, width: LONG, dimension: 'ORANGE' }],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 220, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 0 },
      { offsetX: 540, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-stair-drop-with-shared-and-dim-barriers',
    name: 'Two-Tier Switch Climb Over Shared & Blue Barriers',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 740,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 280, topOffsetFromGround: HIGH, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 460, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-stair-drop-with-shared-and-orange-barriers',
    name: 'Two-Tier Switch Climb Over Shared & Orange Barriers',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 740,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'ORANGE' },
      { offsetX: 280, topOffsetFromGround: HIGH, width: SHORT, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 460, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-sky-cascade-alternating-bo',
    name: 'Sky Cascade Alternating Switch Over Shared Spikes',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 820,
    platforms: [
      { offsetX: 20, topOffsetFromGround: MID, width: SHORT, dimension: 'BLUE' },
      { offsetX: 195, topOffsetFromGround: SKY, width: MED, dimension: 'ORANGE' },
      { offsetX: 495, topOffsetFromGround: HIGH, width: SHORT, dimension: 'BLUE' },
      { offsetX: 675, topOffsetFromGround: LOW, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 100, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 465, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-sky-cascade-alternating-ob',
    name: 'Reverse Sky Cascade Alternating Over Shared Spikes',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 820,
    platforms: [
      { offsetX: 20, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 195, topOffsetFromGround: SKY, width: MED, dimension: 'BLUE' },
      { offsetX: 495, topOffsetFromGround: HIGH, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 675, topOffsetFromGround: LOW, width: SHORT, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 100, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 465, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-switch-barrier-then-jump-shared-medium',
    name: 'Switch Blue Barrier Then Shared Medium Jump',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 680,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
      { offsetX: 500, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'MEDIUM_STRIP' },
    ],
  },
  {
    id: 'combo-switch-orange-barrier-then-jump-shared-medium',
    name: 'Switch Orange Barrier Then Shared Medium Jump',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 680,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
      { offsetX: 500, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'MEDIUM_STRIP' },
    ],
  },
  {
    id: 'combo-shared-medium-then-switch-blue-barrier',
    name: 'Shared Medium Jump Then Switch Blue Barrier',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 690,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'MEDIUM_STRIP' },
      { offsetX: 390, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-shared-medium-then-switch-orange-barrier',
    name: 'Shared Medium Jump Then Switch Orange Barrier',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 690,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'MEDIUM_STRIP' },
      { offsetX: 390, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-midair-switch-into-shared-cluster',
    name: 'Blue Deck Over Shared Pit Into Shared Cluster',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 720,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 270, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 555, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'combo-midair-switch-orange-into-shared-cluster',
    name: 'Orange Deck Over Shared Pit Into Shared Cluster',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 720,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'ORANGE' },
      { offsetX: 270, topOffsetFromGround: MID, width: SHORT, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 555, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' },
    ],
  },
  {
    id: 'combo-long-deck-over-shared-and-orange-barriers',
    name: 'Long Blue Overpass Above Shared & Orange Hazards',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 450,
    platforms: [{ offsetX: 24, topOffsetFromGround: MID, width: LONG, dimension: 'BLUE' }],
    hazards: [
      { offsetX: 84, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 168, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SINGLE', platformIndex: 0 },
    ],
  },
  {
    id: 'combo-long-orange-overpass-above-shared',
    name: 'Long Orange Overpass Above Shared Barrier',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 450,
    platforms: [{ offsetX: 24, topOffsetFromGround: MID, width: LONG, dimension: 'ORANGE' }],
    hazards: [
      { offsetX: 84, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 168, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SINGLE', platformIndex: 0 },
    ],
  },
  {
    id: 'combo-consecutive-spiked-cross-dim-decks-bo',
    name: 'Consecutive Spiked Decks Blue-To-Orange Over Shared',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 820,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: LONG, dimension: 'BLUE' },
      { offsetX: 380, topOffsetFromGround: HIGH, width: LONG, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 200, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 0 },
      { offsetX: 210, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SINGLE', platformIndex: 1 },
      { offsetX: 280, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-consecutive-spiked-cross-dim-decks-ob',
    name: 'Consecutive Spiked Decks Orange-To-Blue Over Shared',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 820,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: LONG, dimension: 'ORANGE' },
      { offsetX: 380, topOffsetFromGround: HIGH, width: LONG, dimension: 'BLUE' },
    ],
    hazards: [
      { offsetX: 200, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE', platformIndex: 0 },
      { offsetX: 210, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'SINGLE', platformIndex: 1 },
      { offsetX: 280, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-shared-single-into-orange-pad-then-blue-barrier',
    name: 'Shared Hop To Orange Deck Then Blue Barrier',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 750,
    platforms: [{ offsetX: 160, topOffsetFromGround: LOW, width: MED, dimension: 'ORANGE' }],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 460, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-shared-single-into-blue-pad-then-orange-barrier',
    name: 'Shared Hop To Blue Deck Then Orange Barrier',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 750,
    platforms: [{ offsetX: 160, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' }],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 460, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' },
    ],
  },
  {
    id: 'combo-apex-cross-guard-finale',
    name: 'Four-Tier Apex Switch Climb Over Shared Floor',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 1000,
    platforms: [
      { offsetX: 20, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 280, topOffsetFromGround: HIGH, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 450, topOffsetFromGround: SKY, width: MED, dimension: 'BLUE' },
      { offsetX: 710, topOffsetFromGround: APEX, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [
      { offsetX: 30, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
      { offsetX: 70, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SINGLE', platformIndex: 2 },
      { offsetX: 660, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' },
    ],
  },

  // =========================================================================
  // E. GROUND GAP PATTERNS (Simple, Wide, Platform-Bridged, Dim & Hazard)
  // =========================================================================
  {
    id: 'gap-simple-112',
    name: 'Simple Chasm Jump',
    category: 'JUMP',
    intensity: 'LOW',
    width: 240,
    platforms: [],
    hazards: [],
    gaps: [{ offsetX: 60, width: 112 }],
  },
  {
    id: 'gap-simple-128',
    name: 'Crisp Chasm Hop',
    category: 'JUMP',
    intensity: 'LOW',
    width: 260,
    platforms: [],
    hazards: [],
    gaps: [{ offsetX: 64, width: 128 }],
  },
  {
    id: 'gap-twin-104',
    name: 'Double Chasm Cadence',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 480,
    platforms: [],
    hazards: [],
    gaps: [
      { offsetX: 48, width: 104 },
      { offsetX: 300, width: 104 },
    ],
  },
  {
    id: 'gap-wide-176',
    name: 'Wide Abyss Leap',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 300,
    platforms: [],
    hazards: [],
    gaps: [{ offsetX: 60, width: 176 }],
  },
  {
    id: 'gap-wide-192',
    name: 'Full-Commitment Wide Chasm',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 320,
    platforms: [],
    hazards: [],
    gaps: [{ offsetX: 60, width: 192 }],
  },
  {
    id: 'gap-dual-bridge-290',
    name: 'Dual Deck Bridge Over Abyss',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 380,
    platforms: [
      { offsetX: 60, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 60, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [],
    gaps: [{ offsetX: 40, width: 290 }],
  },
  {
    id: 'gap-dual-short-steps-340',
    name: 'Dual Stepping Pads Over Abyss',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 440,
    platforms: [
      { offsetX: 50, topOffsetFromGround: LOW, width: SHORT, dimension: 'BLUE' },
      { offsetX: 50, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 220, topOffsetFromGround: LOW, width: SHORT, dimension: 'BLUE' },
      { offsetX: 220, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [],
    gaps: [{ offsetX: 40, width: 340 }],
  },
  {
    id: 'gap-optional-high-perch-136',
    name: 'Jumpable Chasm With Dual Perches',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 300,
    platforms: [
      { offsetX: 70, topOffsetFromGround: LOW, width: SHORT, dimension: 'BLUE' },
      { offsetX: 70, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [],
    gaps: [{ offsetX: 54, width: 136 }],
  },
  {
    id: 'gap-dim-blue-overpass-300',
    name: 'Blue Overpass Across Abyss',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 390,
    platforms: [{ offsetX: 56, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' }],
    hazards: [],
    gaps: [{ offsetX: 40, width: 300 }],
  },
  {
    id: 'gap-dim-orange-overpass-300',
    name: 'Orange Overpass Across Abyss',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 390,
    platforms: [{ offsetX: 56, topOffsetFromGround: LOW, width: MED, dimension: 'ORANGE' }],
    hazards: [],
    gaps: [{ offsetX: 40, width: 300 }],
  },
  {
    id: 'gap-dim-relay-bo-390',
    name: 'Blue-To-Orange Relay Over Chasm',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 490,
    platforms: [
      { offsetX: 50, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 295, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [],
    gaps: [{ offsetX: 36, width: 390 }],
  },
  {
    id: 'gap-dim-relay-ob-390',
    name: 'Orange-To-Blue Relay Over Chasm',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 490,
    platforms: [
      { offsetX: 50, topOffsetFromGround: LOW, width: MED, dimension: 'ORANGE' },
      { offsetX: 295, topOffsetFromGround: MID, width: SHORT, dimension: 'BLUE' },
    ],
    hazards: [],
    gaps: [{ offsetX: 36, width: 390 }],
  },
  {
    id: 'gap-then-shared-spike',
    name: 'Chasm Into Shared Spike',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 460,
    platforms: [],
    hazards: [{ offsetX: 340, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' }],
    gaps: [{ offsetX: 48, width: 120 }],
  },
  {
    id: 'shared-spike-then-gap',
    name: 'Shared Spike Into Chasm',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 460,
    platforms: [],
    hazards: [{ offsetX: 32, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' }],
    gaps: [{ offsetX: 248, width: 128 }],
  },
  {
    id: 'gap-then-blue-barrier',
    name: 'Chasm Into Blue Ground Barrier',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 560,
    platforms: [],
    hazards: [{ offsetX: 280, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' }],
    gaps: [{ offsetX: 48, width: 136 }],
  },
  {
    id: 'gap-then-orange-barrier',
    name: 'Chasm Into Orange Ground Barrier',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 560,
    platforms: [],
    hazards: [{ offsetX: 280, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' }],
    gaps: [{ offsetX: 48, width: 136 }],
  },
  {
    id: 'blue-barrier-then-gap',
    name: 'Blue Ground Barrier Into Chasm',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 520,
    platforms: [],
    hazards: [{ offsetX: 28, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' }],
    gaps: [{ offsetX: 340, width: 144 }],
  },
  {
    id: 'orange-barrier-then-gap',
    name: 'Orange Ground Barrier Into Chasm',
    category: 'COMBINATION',
    intensity: 'MEDIUM',
    width: 520,
    platforms: [],
    hazards: [{ offsetX: 28, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' }],
    gaps: [{ offsetX: 340, width: 144 }],
  },

  // =========================================================================
  // F. OPTIONAL REWARD PLATFORM & GAP+COLLECTIBLE PATTERNS (18 patterns)
  // Rewards remain optional; ground routes stay playable without collecting,
  // and every collectible guarantees a >= 1.55s (>= 1.75s Mystery) safe window.
  // =========================================================================
  {
    id: 'reward-shield-blue-mid-over-shared',
    name: 'Blue Mid Perch Shield Over Shared Spike',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 460,
    weight: 1.05,
    platforms: [{ offsetX: 74, topOffsetFromGround: MID, width: MED, dimension: 'BLUE' }],
    hazards: [{ offsetX: 152, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' }],
    collectibles: [{ offsetX: 96, heightAboveSurface: 28, type: 'SHIELD', platformIndex: 0 }],
  },
  {
    id: 'reward-shield-orange-mid-over-shared',
    name: 'Orange Mid Perch Shield Over Shared Spike',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 460,
    weight: 1.05,
    platforms: [{ offsetX: 74, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' }],
    hazards: [{ offsetX: 152, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' }],
    collectibles: [{ offsetX: 96, heightAboveSurface: 28, type: 'SHIELD', platformIndex: 0 }],
  },
  {
    id: 'reward-shield-blue-deck-over-orange-barrier',
    name: 'Blue Deck Shield Over Orange Barrier',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 470,
    weight: 1.05,
    platforms: [{ offsetX: 84, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' }],
    hazards: [{ offsetX: 28, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' }],
    collectibles: [{ offsetX: 96, heightAboveSurface: 28, type: 'SHIELD', platformIndex: 0 }],
  },
  {
    id: 'reward-shield-gap-perch-blue',
    name: 'Blue Mid Perch Shield Above Chasm',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 440,
    weight: 1.05,
    platforms: [{ offsetX: 76, topOffsetFromGround: MID, width: SHORT, dimension: 'BLUE' }],
    hazards: [],
    gaps: [{ offsetX: 60, width: 128 }],
    collectibles: [{ offsetX: 48, heightAboveSurface: 28, type: 'SHIELD', platformIndex: 0 }],
  },
  {
    id: 'reward-2x-blue-over-orange-barrier',
    name: 'Blue Overpass 2X Over Orange Barrier',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 470,
    weight: 1.05,
    platforms: [{ offsetX: 84, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' }],
    hazards: [{ offsetX: 28, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' }],
    collectibles: [{ offsetX: 96, heightAboveSurface: 28, type: 'MULTIPLIER_2X', platformIndex: 0 }],
  },
  {
    id: 'reward-2x-orange-over-blue-barrier',
    name: 'Orange Overpass 2X Over Blue Barrier',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 470,
    weight: 1.05,
    platforms: [{ offsetX: 84, topOffsetFromGround: LOW, width: MED, dimension: 'ORANGE' }],
    hazards: [{ offsetX: 28, bottomOffsetFromGround: 0, dimension: 'BLUE', formation: 'LONG_STRIP' }],
    collectibles: [{ offsetX: 96, heightAboveSurface: 28, type: 'MULTIPLIER_2X', platformIndex: 0 }],
  },
  {
    id: 'reward-2x-gap-perch-blue',
    name: 'Wide Gap Medium Deck 2X Multiplier',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 460,
    weight: 1.05,
    platforms: [{ offsetX: 60, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' }],
    hazards: [],
    gaps: [{ offsetX: 54, width: 152 }],
    collectibles: [{ offsetX: 96, heightAboveSurface: 28, type: 'MULTIPLIER_2X', platformIndex: 0 }],
  },
  {
    id: 'reward-2x-step-chain-climb',
    name: 'Optional Switch Climb 2X Multiplier',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 590,
    weight: 0.9,
    platforms: [
      { offsetX: 24, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 255, topOffsetFromGround: HIGH, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [{ offsetX: 240, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' }],
    collectibles: [{ offsetX: 48, heightAboveSurface: 28, type: 'MULTIPLIER_2X', platformIndex: 1 }],
  },
  {
    id: 'reward-mystery-blue-mid',
    name: 'Blue Short Perch Mystery Above Shared Strip',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 520,
    weight: 0.95,
    platforms: [{ offsetX: 112, topOffsetFromGround: MID, width: SHORT, dimension: 'BLUE' }],
    hazards: [{ offsetX: 140, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' }],
    collectibles: [{ offsetX: 48, heightAboveSurface: 28, type: 'MYSTERY', platformIndex: 0 }],
  },
  {
    id: 'reward-mystery-orange-mid',
    name: 'Orange Short Perch Mystery Above Shared Strip',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 520,
    weight: 0.95,
    platforms: [{ offsetX: 112, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' }],
    hazards: [{ offsetX: 140, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SHORT_STRIP' }],
    collectibles: [{ offsetX: 48, heightAboveSurface: 28, type: 'MYSTERY', platformIndex: 0 }],
  },
  {
    id: 'reward-mystery-gap-orange-perch',
    name: 'Orange Gap Perch Mystery Cache',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 490,
    weight: 0.95,
    platforms: [{ offsetX: 76, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' }],
    hazards: [],
    gaps: [{ offsetX: 60, width: 128 }],
    collectibles: [{ offsetX: 48, heightAboveSurface: 28, type: 'MYSTERY', platformIndex: 0 }],
  },
  {
    id: 'reward-mystery-combo-bridge',
    name: 'Abyss Relay Bonus Mystery Cache',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 700,
    weight: 0.9,
    platforms: [
      { offsetX: 68, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' },
      { offsetX: 290, topOffsetFromGround: HIGH, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [],
    gaps: [{ offsetX: 50, width: 290 }],
    collectibles: [{ offsetX: 48, heightAboveSurface: 28, type: 'MYSTERY', platformIndex: 1 }],
  },
  {
    id: 'reward-invincible-sky-perch-bo',
    name: 'High Skyway Invincibility Ascent B-O',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 580,
    weight: 0.5,
    platforms: [
      { offsetX: 24, topOffsetFromGround: MID, width: SHORT, dimension: 'BLUE' },
      { offsetX: 190, topOffsetFromGround: SKY, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [{ offsetX: 240, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' }],
    collectibles: [{ offsetX: 96, heightAboveSurface: 28, type: 'INVINCIBILITY', platformIndex: 1 }],
  },
  {
    id: 'reward-invincible-sky-perch-ob',
    name: 'High Skyway Invincibility Ascent O-B',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 580,
    weight: 0.5,
    platforms: [
      { offsetX: 24, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 190, topOffsetFromGround: SKY, width: MED, dimension: 'BLUE' },
    ],
    hazards: [{ offsetX: 240, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' }],
    collectibles: [{ offsetX: 96, heightAboveSurface: 28, type: 'INVINCIBILITY', platformIndex: 1 }],
  },
  {
    id: 'reward-wings-blue-deck-over-orange-barrier',
    name: 'Blue Deck Wings Over Orange Barrier',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 470,
    weight: 0.3,
    platforms: [{ offsetX: 84, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' }],
    hazards: [{ offsetX: 28, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'LONG_STRIP' }],
    collectibles: [{ offsetX: 96, heightAboveSurface: 28, type: 'WINGS', platformIndex: 0 }],
  },
  {
    id: 'reward-wings-orange-perch-over-shared',
    name: 'Orange Mid Perch Wings Over Shared Spike',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 470,
    weight: 0.3,
    platforms: [{ offsetX: 74, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' }],
    hazards: [{ offsetX: 152, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' }],
    collectibles: [{ offsetX: 96, heightAboveSurface: 28, type: 'WINGS', platformIndex: 0 }],
  },
  {
    id: 'reward-heart-apex-climb-bo',
    name: 'Apex Heart Ascent B-O-B',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 720,
    weight: 0.32,
    platforms: [
      { offsetX: 20, topOffsetFromGround: MID, width: SHORT, dimension: 'BLUE' },
      { offsetX: 185, topOffsetFromGround: SKY, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 355, topOffsetFromGround: APEX, width: SHORT, dimension: 'BLUE' },
    ],
    hazards: [],
    gaps: [{ offsetX: 180, width: 136 }],
    collectibles: [{ offsetX: 48, heightAboveSurface: 28, type: 'HEART', platformIndex: 2 }],
  },
  {
    id: 'reward-heart-apex-climb-ob',
    name: 'Apex Heart Ascent O-B-O',
    category: 'JUMP',
    intensity: 'HIGH',
    width: 720,
    weight: 0.32,
    platforms: [
      { offsetX: 20, topOffsetFromGround: MID, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 185, topOffsetFromGround: SKY, width: SHORT, dimension: 'BLUE' },
      { offsetX: 355, topOffsetFromGround: APEX, width: SHORT, dimension: 'ORANGE' },
    ],
    hazards: [],
    gaps: [{ offsetX: 180, width: 136 }],
    collectibles: [{ offsetX: 48, heightAboveSurface: 28, type: 'HEART', platformIndex: 2 }],
  },

  // =========================================================================
  // D. RECOVERY / BREATHING PATTERNS (12 = 10%)
  // Genuinely hazard-free stretches between demanding sequences.
  // =========================================================================
  {
    id: 'recovery-short',
    name: 'Short Recovery Corridor',
    category: 'RECOVERY',
    intensity: 'LOW',
    width: 210,
    platforms: [],
    hazards: [],
  },
  {
    id: 'recovery-medium',
    name: 'Medium Recovery Corridor',
    category: 'RECOVERY',
    intensity: 'LOW',
    width: 300,
    platforms: [],
    hazards: [],
  },
  {
    id: 'recovery-wide',
    name: 'Wide Recovery Corridor',
    category: 'RECOVERY',
    intensity: 'LOW',
    width: 390,
    platforms: [],
    hazards: [],
  },
  {
    id: 'recovery-blue-low-deck',
    name: 'Safe Blue Low Perch',
    category: 'RECOVERY',
    intensity: 'LOW',
    width: 320,
    platforms: [{ offsetX: 64, topOffsetFromGround: LOW, width: MED, dimension: 'BLUE' }],
    hazards: [],
  },
  {
    id: 'recovery-orange-low-deck',
    name: 'Safe Orange Low Perch',
    category: 'RECOVERY',
    intensity: 'LOW',
    width: 320,
    platforms: [{ offsetX: 64, topOffsetFromGround: LOW, width: MED, dimension: 'ORANGE' }],
    hazards: [],
  },
  {
    id: 'recovery-blue-long-skyway',
    name: 'Safe Blue Long Skyway',
    category: 'RECOVERY',
    intensity: 'LOW',
    width: 440,
    platforms: [{ offsetX: 28, topOffsetFromGround: LOW, width: LONG, dimension: 'BLUE' }],
    hazards: [],
  },
  {
    id: 'recovery-orange-long-skyway',
    name: 'Safe Orange Long Skyway',
    category: 'RECOVERY',
    intensity: 'LOW',
    width: 440,
    platforms: [{ offsetX: 28, topOffsetFromGround: LOW, width: LONG, dimension: 'ORANGE' }],
    hazards: [],
  },
  {
    id: 'recovery-blue-mid-deck',
    name: 'Safe Blue Mid Deck',
    category: 'RECOVERY',
    intensity: 'LOW',
    width: 300,
    platforms: [{ offsetX: 54, topOffsetFromGround: MID, width: MED, dimension: 'BLUE' }],
    hazards: [],
  },
  {
    id: 'recovery-orange-mid-deck',
    name: 'Safe Orange Mid Deck',
    category: 'RECOVERY',
    intensity: 'LOW',
    width: 300,
    platforms: [{ offsetX: 54, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' }],
    hazards: [],
  },
  {
    id: 'recovery-twin-perches-bo',
    name: 'Safe Twin Perches Blue-Orange',
    category: 'RECOVERY',
    intensity: 'LOW',
    width: 450,
    platforms: [
      { offsetX: 24, topOffsetFromGround: LOW, width: SHORT, dimension: 'BLUE' },
      { offsetX: 215, topOffsetFromGround: MID, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [],
  },
  {
    id: 'recovery-twin-perches-ob',
    name: 'Safe Twin Perches Orange-Blue',
    category: 'RECOVERY',
    intensity: 'LOW',
    width: 450,
    platforms: [
      { offsetX: 24, topOffsetFromGround: LOW, width: SHORT, dimension: 'ORANGE' },
      { offsetX: 215, topOffsetFromGround: MID, width: MED, dimension: 'BLUE' },
    ],
    hazards: [],
  },
  {
    id: 'recovery-dual-parallel-safe',
    name: 'Safe Parallel Blue-And-Orange Decks',
    category: 'RECOVERY',
    intensity: 'LOW',
    width: 430,
    platforms: [
      { offsetX: 24, topOffsetFromGround: LOW, width: LONG, dimension: 'BLUE' },
      { offsetX: 60, topOffsetFromGround: HIGH, width: MED, dimension: 'ORANGE' },
    ],
    hazards: [],
  },
];
