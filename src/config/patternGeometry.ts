import {
  DIFFICULTY_CONFIG,
  HAZARD_FORMATIONS,
  PLATFORM_WIDTHS,
} from './constants';
import type {
  CollectiblePlacement,
  GroundGapPlacement,
  HazardFormation,
  HazardPlacement,
  ObstaclePattern,
  PlatformPlacement,
} from './patterns';

export const SPEED_GEOMETRY_TARGETS = {
  baseSpeed: DIFFICULTY_CONFIG.BASE_SCROLL_SPEED, // 340 px/s
  pivotSpeed: 390, // 390 px/s existing transition checkpoint
  maxSpeed: DIFFICULTY_CONFIG.MAX_SCROLL_SPEED, // 440 px/s
  shortPlatformAtPivot: 102,
  mediumPlatformAtPivot: 202,
  longPlatformAtPivot: 396,
  shortPlatformAtMax: 108, // Default 96 -> 108
  mediumPlatformAtMax: 210, // Default 192 -> 210
  longPlatformAtMax: 408, // Default 384 -> 408
  extendedShortPlatformAtMax: 116, // Consecutive/chain sequences: 102 -> 116
  extendedMediumPlatformAtMax: 222, // Consecutive/chain sequences: 202 -> 222
  extendedLongPlatformAtMax: 420, // Consecutive/spiked chains: 396 -> 420
  shortStripScaleAtMax: 1.0834, // 72 -> 78 (+8.33%)
  mediumStripScaleAtMax: 1.125, // 144 -> 162 (+12.5%)
  longStripScaleAtMax: 1.1508, // 252 -> 290 (+15.08%)
  selectedGapScaleAtMax: 1.1, // +10% (+8-12% range)
} as const;

/**
 * Consecutive platform sequences, repeated-jump chains, and jump-dependent spiked/relay decks
 * whose platforms extend gradually from 390 px/s geometry up to 116 / 222 / 420 px at 440 px/s
 * to provide a fair grounded second-jump window at Mastery speeds.
 */
export const SEQUENCE_EXTENDED_PLATFORM_IDS: ReadonlySet<string> = new Set([
  'jump-dual-short-pads-over-shared-pit',
  'jump-shared-spike-then-high-dual-deck',
  'jump-dual-sky-cascade',
  'jump-dual-wide-gap-short-pads',
  'jump-dual-long-spiked-deck',
  'jump-dual-long-strip-deck',
  'jump-shared-end-spike-deck',
  'combo-short-island-switch-bo',
  'combo-short-island-switch-ob',
  'combo-apex-climb-over-shared-floor',
  'combo-sky-cascade-alternating-bo',
  'combo-sky-cascade-alternating-ob',
  'combo-apex-cross-guard-finale',
  'combo-blue-deck-shared-spike-into-orange',
  'combo-orange-deck-shared-spike-into-blue',
  'combo-consecutive-spiked-cross-dim-decks-bo',
  'combo-consecutive-spiked-cross-dim-decks-ob',
  'combo-drop-off-deck-into-switch-bo',
  'combo-drop-off-deck-into-switch-ob',
  'combo-jump-shared-switch-land-long-spiked-orange',
  'combo-jump-shared-switch-land-long-spiked-blue',
  'combo-long-deck-over-shared-and-orange-barriers',
  'combo-long-orange-overpass-above-shared',
  'combo-cross-dim-guard-on-blue-over-shared',
  'combo-cross-dim-guard-on-orange-over-shared',
  'combo-shared-single-into-orange-pad-then-blue-barrier',
  'combo-shared-single-into-blue-pad-then-orange-barrier',
  'gap-dual-short-steps-340',
  'gap-dim-relay-bo-390',
  'gap-dim-relay-ob-390',
  'reward-2x-step-chain-climb',
  'reward-mystery-combo-bridge',
]);

/**
 * Precision-challenge patterns whose SHORT (96px) platforms remain unchanged
 * across all speeds so narrow-landing skill tests stay distinct.
 */
export const PRECISION_UNSCALED_SHORT_PLATFORM_IDS: ReadonlySet<string> = new Set([
  'jump-shared-stair-with-ground-gap',
  'combo-three-tier-bob-over-shared',
  'combo-three-tier-obo-over-shared',
  'combo-stair-drop-with-shared-and-dim-barriers',
  'combo-stair-drop-with-shared-and-orange-barriers',
  'combo-midair-switch-into-shared-cluster',
  'combo-midair-switch-orange-into-shared-cluster',
  'gap-optional-high-perch-136',
  'reward-invincible-sky-perch-bo',
  'reward-invincible-sky-perch-ob',
  'reward-heart-apex-climb-bo',
  'reward-heart-apex-climb-ob',
]);

/**
 * Precision-cadence patterns whose SHORT_STRIP (72px) hazards remain unchanged
 * across all speeds to preserve tight separated rhythm formations.
 */
export const PRECISION_UNSCALED_SHORT_STRIP_IDS: ReadonlySet<string> = new Set([
  'jump-shared-short-strip',
  'jump-shared-short-strip-late',
  'jump-shared-cluster-then-hop',
  'jump-shared-hop-then-cluster',
  'jump-shared-quad-mini-hops',
  'jump-shared-underpass-clear',
  'jump-dual-long-strip-deck',
  'switch-quad-cadence-bo',
  'switch-quad-cadence-ob',
  'combo-alternating-jump-switch-4beat-bo',
  'combo-alternating-jump-switch-4beat-ob',
  'combo-cross-dim-guard-on-blue-over-shared',
  'combo-cross-dim-guard-on-orange-over-shared',
  'combo-midair-switch-into-shared-cluster',
  'combo-midair-switch-orange-into-shared-cluster',
  'reward-mystery-blue-mid',
  'reward-mystery-orange-mid',
]);

/**
 * Selected ground-gap patterns that widen modestly (+10% max) at higher speeds
 * while keeping twin-hop precision, high-perch, relay, and reward gaps untouched.
 */
export const SCALED_GAP_PATTERN_IDS: ReadonlySet<string> = new Set([
  'gap-simple-112',
  'gap-simple-128',
  'gap-wide-176',
  'gap-wide-192',
  'gap-dual-bridge-290',
  'gap-dim-blue-overpass-300',
  'gap-dim-orange-overpass-300',
  'gap-then-shared-spike',
  'shared-spike-then-gap',
  'gap-then-blue-barrier',
  'gap-then-orange-barrier',
  'blue-barrier-then-gap',
  'orange-barrier-then-gap',
]);

function roundEvenPx(value: number): number {
  return Math.round(value / 2) * 2;
}

export function quantizeGeometrySpeed(speed: number): number {
  const safe = Number.isFinite(speed) ? speed : DIFFICULTY_CONFIG.BASE_SCROLL_SPEED;
  return Math.max(
    DIFFICULTY_CONFIG.BASE_SCROLL_SPEED,
    Math.min(
      DIFFICULTY_CONFIG.MAX_SCROLL_SPEED,
      Math.ceil(safe / DIFFICULTY_CONFIG.SPEED_QUANTIZE_STEP) *
        DIFFICULTY_CONFIG.SPEED_QUANTIZE_STEP
    )
  );
}

export function getGeometryScaleProgress(speed: number): number {
  const quantized = quantizeGeometrySpeed(speed);
  const span =
    SPEED_GEOMETRY_TARGETS.maxSpeed - SPEED_GEOMETRY_TARGETS.baseSpeed;
  if (span <= 0) {
    return 0;
  }
  return Math.max(
    0,
    Math.min(1, (quantized - SPEED_GEOMETRY_TARGETS.baseSpeed) / span)
  );
}

export function getScaledPlatformWidth(
  pattern: ObstaclePattern,
  baseWidth: number,
  progress: number,
  quantizedSpeed: number = DIFFICULTY_CONFIG.BASE_SCROLL_SPEED +
    progress * (SPEED_GEOMETRY_TARGETS.maxSpeed - SPEED_GEOMETRY_TARGETS.baseSpeed)
): number {
  if (progress <= 0 || pattern.category === 'RECOVERY') {
    return baseWidth;
  }

  const useSequenceExtension =
    quantizedSpeed > SPEED_GEOMETRY_TARGETS.pivotSpeed &&
    SEQUENCE_EXTENDED_PLATFORM_IDS.has(pattern.id);
  const pivotSpan =
    SPEED_GEOMETRY_TARGETS.maxSpeed - SPEED_GEOMETRY_TARGETS.pivotSpeed;
  const highProgress =
    useSequenceExtension && pivotSpan > 0
      ? Math.max(
          0,
          Math.min(1, (quantizedSpeed - SPEED_GEOMETRY_TARGETS.pivotSpeed) / pivotSpan)
        )
      : 0;

  if (baseWidth === PLATFORM_WIDTHS.SHORT) {
    if (PRECISION_UNSCALED_SHORT_PLATFORM_IDS.has(pattern.id)) {
      return baseWidth;
    }
    if (useSequenceExtension) {
      return roundEvenPx(
        SPEED_GEOMETRY_TARGETS.shortPlatformAtPivot +
          (SPEED_GEOMETRY_TARGETS.extendedShortPlatformAtMax -
            SPEED_GEOMETRY_TARGETS.shortPlatformAtPivot) *
            highProgress
      );
    }
    return roundEvenPx(
      baseWidth +
        (SPEED_GEOMETRY_TARGETS.shortPlatformAtMax - baseWidth) * progress
    );
  }

  if (baseWidth === PLATFORM_WIDTHS.MEDIUM) {
    if (pattern.intensity === 'LOW') {
      return baseWidth;
    }
    if (useSequenceExtension) {
      return roundEvenPx(
        SPEED_GEOMETRY_TARGETS.mediumPlatformAtPivot +
          (SPEED_GEOMETRY_TARGETS.extendedMediumPlatformAtMax -
            SPEED_GEOMETRY_TARGETS.mediumPlatformAtPivot) *
            highProgress
      );
    }
    return roundEvenPx(
      baseWidth +
        (SPEED_GEOMETRY_TARGETS.mediumPlatformAtMax - baseWidth) * progress
    );
  }

  if (baseWidth === PLATFORM_WIDTHS.LONG) {
    if (pattern.intensity === 'LOW') {
      return baseWidth;
    }
    if (useSequenceExtension) {
      return roundEvenPx(
        SPEED_GEOMETRY_TARGETS.longPlatformAtPivot +
          (SPEED_GEOMETRY_TARGETS.extendedLongPlatformAtMax -
            SPEED_GEOMETRY_TARGETS.longPlatformAtPivot) *
            highProgress
      );
    }
    return roundEvenPx(
      baseWidth +
        (SPEED_GEOMETRY_TARGETS.longPlatformAtMax - baseWidth) * progress
    );
  }

  return baseWidth;
}

export function getHazardBaseWidth(spec: HazardPlacement): number {
  return spec.width ?? HAZARD_FORMATIONS[spec.formation ?? 'SINGLE'];
}

export function getScaledHazardWidth(
  pattern: ObstaclePattern,
  spec: HazardPlacement,
  progress: number
): number {
  const baseWidth = getHazardBaseWidth(spec);
  if (progress <= 0 || pattern.category === 'RECOVERY') {
    return baseWidth;
  }

  // Reward patterns keep hazards untouched so optional rewards stay non-punitive.
  if (pattern.id.startsWith('reward-')) {
    return baseWidth;
  }

  const formation: HazardFormation = spec.formation ?? 'SINGLE';
  if (formation === 'SINGLE') {
    return baseWidth;
  }

  if (formation === 'SHORT_STRIP') {
    if (
      pattern.intensity === 'LOW' ||
      PRECISION_UNSCALED_SHORT_STRIP_IDS.has(pattern.id)
    ) {
      return baseWidth;
    }
    return roundEvenPx(
      baseWidth *
        (1 + (SPEED_GEOMETRY_TARGETS.shortStripScaleAtMax - 1) * progress)
    );
  }

  if (formation === 'MEDIUM_STRIP') {
    return roundEvenPx(
      baseWidth *
        (1 + (SPEED_GEOMETRY_TARGETS.mediumStripScaleAtMax - 1) * progress)
    );
  }

  if (formation === 'LONG_STRIP') {
    // Ground-level SHARED long strips only expand when a LONG overpass deck covers the expanded span;
    // otherwise they either have no bypass platform or bridge tight cascading landings.
    if (
      spec.dimension === 'SHARED' &&
      spec.platformIndex === undefined
    ) {
      const hazEnd = spec.offsetX + baseWidth;
      const expandedEnd = spec.offsetX + SPEED_GEOMETRY_TARGETS.longStripScaleAtMax * baseWidth;
      const hasProtectiveDeck = pattern.platforms.some(
        (p) => p.width >= PLATFORM_WIDTHS.LONG && p.offsetX <= spec.offsetX + 40 && p.offsetX + p.width >= expandedEnd - 48
      );
      if (!hasProtectiveDeck && (pattern.platforms.length === 0 || hazEnd > 0)) {
        return baseWidth;
      }
    }
    return roundEvenPx(
      baseWidth *
        (1 + (SPEED_GEOMETRY_TARGETS.longStripScaleAtMax - 1) * progress)
    );
  }

  return baseWidth;
}

export function getScaledGapWidth(
  pattern: ObstaclePattern,
  baseWidth: number,
  progress: number
): number {
  if (
    progress <= 0 ||
    pattern.category === 'RECOVERY' ||
    !SCALED_GAP_PATTERN_IDS.has(pattern.id)
  ) {
    return baseWidth;
  }
  return roundEvenPx(
    baseWidth *
      (1 + (SPEED_GEOMETRY_TARGETS.selectedGapScaleAtMax - 1) * progress)
  );
}

interface GroundExpansion {
  kind: 'hazard' | 'gap';
  oldStart: number;
  oldEnd: number;
  oldW: number;
  newW: number;
  deltaW: number;
  shiftedStart: number;
}

function resolvePatternUncached(
  pattern: ObstaclePattern,
  quantizedSpeed: number
): ObstaclePattern {
  const progress = getGeometryScaleProgress(quantizedSpeed);
  if (progress <= 0 || pattern.category === 'RECOVERY') {
    return pattern;
  }

  // 1. Collect all ground-level hazards & ground gaps in horizontal order
  // so expanding an element shifts downstream elements cleanly without overlap.
  const groundItems: Array<{
    kind: 'hazard' | 'gap';
    index: number;
    oldStart: number;
    oldW: number;
    newW: number;
  }> = [];

  for (let i = 0; i < pattern.hazards.length; i += 1) {
    const h = pattern.hazards[i]!;
    if (h.platformIndex !== undefined) {
      continue;
    }
    const oldW = getHazardBaseWidth(h);
    const newW = getScaledHazardWidth(pattern, h, progress);
    groundItems.push({
      kind: 'hazard',
      index: i,
      oldStart: h.offsetX,
      oldW,
      newW,
    });
  }

  if (pattern.gaps) {
    for (let i = 0; i < pattern.gaps.length; i += 1) {
      const g = pattern.gaps[i]!;
      const newW = getScaledGapWidth(pattern, g.width, progress);
      groundItems.push({
        kind: 'gap',
        index: i,
        oldStart: g.offsetX,
        oldW: g.width,
        newW,
      });
    }
  }

  groundItems.sort((a, b) => a.oldStart - b.oldStart);

  const expansions: GroundExpansion[] = [];
  const hazardOffsetByIdx = new Map<number, number>();
  const hazardWidthByIdx = new Map<number, number>();
  const gapOffsetByIdx = new Map<number, number>();
  const gapWidthByIdx = new Map<number, number>();

  let cumGroundShift = 0;
  let lastOldEnd = -Infinity;

  for (const item of groundItems) {
    const shiftHere =
      item.oldStart >= lastOldEnd ? cumGroundShift : cumGroundShift;
    const shiftedStart = item.oldStart + shiftHere;
    const deltaW = item.newW - item.oldW;

    if (item.kind === 'hazard') {
      hazardOffsetByIdx.set(item.index, shiftedStart);
      hazardWidthByIdx.set(item.index, item.newW);
    } else {
      gapOffsetByIdx.set(item.index, shiftedStart);
      gapWidthByIdx.set(item.index, item.newW);
    }

    if (deltaW !== 0) {
      expansions.push({
        kind: item.kind,
        oldStart: item.oldStart,
        oldEnd: item.oldStart + item.oldW,
        oldW: item.oldW,
        newW: item.newW,
        deltaW,
        shiftedStart,
      });
      cumGroundShift += deltaW;
    }
    lastOldEnd = Math.max(lastOldEnd, item.oldStart + item.oldW);
  }

  const mapPointFromGround = (oldX: number): number => {
    let shift = 0;
    for (const exp of expansions) {
      if (oldX >= exp.oldEnd) {
        shift += exp.deltaW;
      } else if (oldX > exp.oldStart) {
        const frac = (oldX - exp.oldStart) / exp.oldW;
        return Math.round(exp.shiftedStart + frac * exp.newW);
      }
    }
    return oldX + shift;
  };

  // 2. Scale elevated platforms without increasing downstream platform gaps.
  const scaledPlatforms: PlatformPlacement[] = pattern.platforms.map((p) => {
    const newW = getScaledPlatformWidth(pattern, p.width, progress, quantizedSpeed);
    let shift = 0;
    let overGapAdjustment = 0;

    for (const exp of expansions) {
      if (p.offsetX >= exp.oldEnd) {
        shift += exp.deltaW;
      } else if (
        exp.kind === 'gap' &&
        p.offsetX >= exp.oldStart - 24 &&
        p.offsetX + p.width <= exp.oldEnd + 24
      ) {
        // Platform sits directly over this expanded pit; keep it balanced horizontally.
        const deltaPlat = newW - p.width;
        overGapAdjustment += Math.round((exp.deltaW - deltaPlat) / 2);
      }
    }

    return {
      offsetX: p.offsetX + shift + overGapAdjustment,
      topOffsetFromGround: p.topOffsetFromGround,
      width: newW,
      dimension: p.dimension,
    };
  });

  // Guard only against an extended earlier platform physically touching a close sequential platform.
  if (scaledPlatforms.length > 1) {
    const order = scaledPlatforms
      .map((_, i) => i)
      .sort((a, b) => pattern.platforms[a]!.offsetX - pattern.platforms[b]!.offsetX);
    for (let k = 1; k < order.length; k += 1) {
      const prevIdx = order[k - 1]!;
      const curIdx = order[k]!;
      const prevBase = pattern.platforms[prevIdx]!;
      const curBase = pattern.platforms[curIdx]!;
      const baseGap = curBase.offsetX - (prevBase.offsetX + prevBase.width);
      if (baseGap >= 16) {
        const prevScaled = scaledPlatforms[prevIdx]!;
        const curScaled = scaledPlatforms[curIdx]!;
        const minPhysicalOffset = prevScaled.offsetX + prevScaled.width + 16;
        if (curScaled.offsetX < minPhysicalOffset) {
          scaledPlatforms[curIdx] = {
            ...curScaled,
            offsetX: minPhysicalOffset,
          };
        }
      }
    }
  }

  // 3. Rebuild hazards with shifted ground offsets or widened host platforms.
  const scaledHazards: HazardPlacement[] = pattern.hazards.map((h, idx) => {
    const newW = getScaledHazardWidth(pattern, h, progress);
    if (h.platformIndex !== undefined) {
      const hostBase = pattern.platforms[h.platformIndex]!;
      const hostScaled = scaledPlatforms[h.platformIndex]!;
      const hostDeltaW = hostScaled.width - hostBase.width;
      const hazDeltaW = newW - getHazardBaseWidth(h);
      // Keep platform-mounted hazard proportionally anchored & inside right platform margin.
      const frac = hostBase.width > 0 ? h.offsetX / hostBase.width : 0;
      const shiftedLocalX = Math.max(
        h.offsetX,
        Math.min(
          hostScaled.width - newW - 12,
          Math.round(h.offsetX + frac * hostDeltaW - hazDeltaW * 0.25)
        )
      );
      return {
        offsetX: shiftedLocalX,
        bottomOffsetFromGround: h.bottomOffsetFromGround,
        dimension: h.dimension,
        formation: h.formation,
        width: newW,
        platformIndex: h.platformIndex,
      };
    }

    return {
      offsetX: hazardOffsetByIdx.get(idx) ?? h.offsetX,
      bottomOffsetFromGround: h.bottomOffsetFromGround,
      dimension: h.dimension,
      formation: h.formation,
      width: hazardWidthByIdx.get(idx) ?? newW,
    };
  });

  // 4. Rebuild ground gaps cleanly.
  const scaledGaps: GroundGapPlacement[] | undefined = pattern.gaps?.map(
    (g, idx) => ({
      offsetX: gapOffsetByIdx.get(idx) ?? g.offsetX,
      width: gapWidthByIdx.get(idx) ?? g.width,
    })
  );

  // 5. Reposition collectibles proportionally with ground expansions or host platform widening.
  const scaledCollectibles: CollectiblePlacement[] | undefined =
    pattern.collectibles?.map((c) => {
      if (c.platformIndex !== undefined) {
        const hostBase = pattern.platforms[c.platformIndex]!;
        const hostScaled = scaledPlatforms[c.platformIndex]!;
        const ratio = hostBase.width > 0 ? c.offsetX / hostBase.width : 0.5;
        return {
          offsetX: Math.round(ratio * hostScaled.width),
          heightAboveSurface: c.heightAboveSurface,
          type: c.type,
          platformIndex: c.platformIndex,
          spawnChance: c.spawnChance,
        };
      }
      return {
        offsetX: mapPointFromGround(c.offsetX),
        heightAboveSurface: c.heightAboveSurface,
        type: c.type,
        spawnChance: c.spawnChance,
      };
    });

  // 6. Preserve trailing runway after the rightmost obstacle.
  let maxEnd = 0;
  for (const p of scaledPlatforms) {
    maxEnd = Math.max(maxEnd, p.offsetX + p.width);
  }
  for (const h of scaledHazards) {
    const hw = h.width ?? HAZARD_FORMATIONS[h.formation ?? 'SINGLE'];
    const end =
      h.platformIndex !== undefined
        ? scaledPlatforms[h.platformIndex]!.offsetX + h.offsetX + hw
        : h.offsetX + hw;
    maxEnd = Math.max(maxEnd, end);
  }
  if (scaledGaps) {
    for (const g of scaledGaps) {
      maxEnd = Math.max(maxEnd, g.offsetX + g.width);
    }
  }
  if (scaledCollectibles) {
    for (const c of scaledCollectibles) {
      const cx =
        c.platformIndex !== undefined
          ? scaledPlatforms[c.platformIndex]!.offsetX + c.offsetX
          : c.offsetX;
      maxEnd = Math.max(maxEnd, cx + 16);
    }
  }

  let baseMaxEnd = 0;
  for (const p of pattern.platforms) {
    baseMaxEnd = Math.max(baseMaxEnd, p.offsetX + p.width);
  }
  for (const h of pattern.hazards) {
    const hw = getHazardBaseWidth(h);
    const end =
      h.platformIndex !== undefined
        ? pattern.platforms[h.platformIndex]!.offsetX + h.offsetX + hw
        : h.offsetX + hw;
    baseMaxEnd = Math.max(baseMaxEnd, end);
  }
  if (pattern.gaps) {
    for (const g of pattern.gaps) {
      baseMaxEnd = Math.max(baseMaxEnd, g.offsetX + g.width);
    }
  }
  const trailingMargin = Math.max(16, pattern.width - baseMaxEnd);
  const resolvedWidth = Math.max(
    pattern.width + cumGroundShift,
    Math.ceil(maxEnd + trailingMargin)
  );

  // Check whether anything actually changed; return original reference if identical.
  const anyChanged =
    resolvedWidth !== pattern.width ||
    scaledPlatforms.some(
      (p, i) =>
        p.width !== pattern.platforms[i]!.width ||
        p.offsetX !== pattern.platforms[i]!.offsetX
    ) ||
    scaledHazards.some((h, i) => {
      const orig = pattern.hazards[i]!;
      return (
        h.offsetX !== orig.offsetX ||
        (h.width ?? getHazardBaseWidth(orig)) !== getHazardBaseWidth(orig)
      );
    }) ||
    Boolean(
      scaledGaps?.some(
        (g, i) =>
          g.width !== pattern.gaps![i]!.width ||
          g.offsetX !== pattern.gaps![i]!.offsetX
      )
    );

  if (!anyChanged) {
    return pattern;
  }

  return {
    id: pattern.id,
    name: pattern.name,
    category: pattern.category,
    intensity: pattern.intensity,
    width: resolvedWidth,
    platforms: scaledPlatforms,
    hazards: scaledHazards,
    gaps: scaledGaps,
    collectibles: scaledCollectibles,
    weight: pattern.weight,
  };
}

const resolvedPatternCache = new Map<number, WeakMap<ObstaclePattern, ObstaclePattern>>();

export function clearResolvedPatternGeometryCache(): void {
  resolvedPatternCache.clear();
}

/**
 * Resolves and caches a pattern's speed-responsive obstacle dimensions for a
 * quantized difficulty speed. Returns the base pattern directly at 340 px/s
 * or for unchanged/recovery patterns (zero per-frame allocations).
 */
export function resolvePatternGeometryForSpeed(
  pattern: ObstaclePattern,
  speed: number
): ObstaclePattern {
  const quantizedSpeed = quantizeGeometrySpeed(speed);
  if (
    quantizedSpeed <= DIFFICULTY_CONFIG.BASE_SCROLL_SPEED ||
    pattern.category === 'RECOVERY'
  ) {
    return pattern;
  }

  let speedMap = resolvedPatternCache.get(quantizedSpeed);
  if (!speedMap) {
    speedMap = new WeakMap<ObstaclePattern, ObstaclePattern>();
    resolvedPatternCache.set(quantizedSpeed, speedMap);
  }

  const cached = speedMap.get(pattern);
  if (cached !== undefined) {
    return cached;
  }

  const resolved = resolvePatternUncached(pattern, quantizedSpeed);
  speedMap.set(pattern, resolved);
  return resolved;
}
