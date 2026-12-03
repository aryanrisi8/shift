import {
  COLLECTIBLE_CONFIG,
  DIFFICULTY_CONFIG,
  DIMENSION_CONFIG,
  HAZARD_FORMATIONS,
  PHYSICS_CONFIG,
  PLAYER_CONFIG,
  SPAWN_CONFIG,
  WORLD_CONFIG,
  type Dimension,
  type HazardDimension,
} from '../config/constants';
import type { ObstaclePattern } from '../config/patterns';

export interface RouteEvalOptions {
  scrollSpeed?: number;
  dt?: number;
  startX?: number;
  exitMarginX?: number;
  requireGroundedBeforeX?: number;
  hazardMarginPx?: number;
  extraCooldownMs?: number;
  minDwellSteps?: number;
  edgeMarginPx?: number;
  evaluateBothDimensions?: boolean;
}

export interface DimensionRouteResult {
  passable: boolean;
  failedAtX: number | null;
}

export interface PatternRouteResult {
  passable: boolean;
  fromBlue: DimensionRouteResult;
  fromOrange: DimensionRouteResult;
}

const MAX_FRONTIER_STATES = 2048;
const frontierAY = new Float64Array(MAX_FRONTIER_STATES);
const frontierAVy = new Float64Array(MAX_FRONTIER_STATES);
const frontierAGrounded = new Uint8Array(MAX_FRONTIER_STATES);
const frontierADwell = new Uint8Array(MAX_FRONTIER_STATES);
const frontierADim = new Uint8Array(MAX_FRONTIER_STATES);
const frontierACd = new Float64Array(MAX_FRONTIER_STATES);

const frontierBY = new Float64Array(MAX_FRONTIER_STATES);
const frontierBVy = new Float64Array(MAX_FRONTIER_STATES);
const frontierBGrounded = new Uint8Array(MAX_FRONTIER_STATES);
const frontierBDwell = new Uint8Array(MAX_FRONTIER_STATES);
const frontierBDim = new Uint8Array(MAX_FRONTIER_STATES);
const frontierBCd = new Float64Array(MAX_FRONTIER_STATES);

const sharedSpanStarts = new Float64Array(16);
const sharedSpanEnds = new Float64Array(16);
const sharedPlatLeft = new Float64Array(16);
const sharedPlatRight = new Float64Array(16);
const sharedPlatTop = new Float64Array(16);
const sharedPlatBottom = new Float64Array(16);
const sharedPlatDimBit = new Uint8Array(16);
const sharedHazLeft = new Float64Array(32);
const sharedHazRight = new Float64Array(32);
const sharedHazTop = new Float64Array(32);
const sharedHazBottom = new Float64Array(32);
const sharedHazDimCode = new Uint8Array(32);
const sharedSeen = new Set<number>();

/**
 * Deterministic 60Hz physics & collision route solver for SHIFT patterns.
 * Uses zero-allocation typed frontier buffers and integer-packed deduplication keys.
 */
export function evaluatePatternRouteAtSpeed(
  pattern: ObstaclePattern,
  options: RouteEvalOptions = {}
): PatternRouteResult {
  // Pure obstacle-free recovery corridors without gaps or hazards are always passable.
  if (
    pattern.hazards.length === 0 &&
    (!pattern.gaps || pattern.gaps.length === 0) &&
    pattern.platforms.length === 0
  ) {
    return {
      passable: true,
      fromBlue: { passable: true, failedAtX: null },
      fromOrange: { passable: true, failedAtX: null },
    };
  }

  const vx = options.scrollSpeed ?? PLAYER_CONFIG.HORIZONTAL_SPEED;
  const v0 = PLAYER_CONFIG.JUMP_VELOCITY;
  const gravity = PHYSICS_CONFIG.GRAVITY_Y;
  const halfW = PLAYER_CONFIG.WIDTH / 2;
  const halfH = PLAYER_CONFIG.HEIGHT / 2;
  const groundY = WORLD_CONFIG.GROUND_Y;
  const standingY = groundY - halfH;
  const platH = DIMENSION_CONFIG.PLATFORM_HEIGHT;
  const marginPx = options.hazardMarginPx ?? 5;
  const insetX = DIMENSION_CONFIG.HAZARD_HITBOX_INSET_X - marginPx;
  const hitH = DIMENSION_CONFIG.HAZARD_HITBOX_HEIGHT + marginPx;
  const cooldownMsTotal =
    DIMENSION_CONFIG.SWITCH_COOLDOWN_MS + (options.extraCooldownMs ?? 45);
  const minDwellSteps = options.minDwellSteps ?? 3;
  const edgeMarginPx = options.edgeMarginPx ?? 6;

  const dt = options.dt ?? 1 / 60;
  const dx = vx * dt;
  const cooldownStepMs = dt * 1000;
  const speedRatio = vx / PLAYER_CONFIG.HORIZONTAL_SPEED;
  const startX = options.startX ?? -Math.round(165 * speedRatio);
  const defaultExit = Math.round(165 * speedRatio);
  const exitMarginX = options.exitMarginX ?? defaultExit;
  const goalX = pattern.width + exitMarginX;
  const requireGroundedBeforeX = options.requireGroundedBeforeX ?? pattern.width + exitMarginX;

  let spanCount = 0;
  let cursorX = startX - 40;
  if (pattern.gaps && pattern.gaps.length > 0) {
    const sortedGaps =
      pattern.gaps.length === 1
        ? pattern.gaps
        : [...pattern.gaps].sort((a, b) => a.offsetX - b.offsetX);
    for (let i = 0; i < sortedGaps.length; i += 1) {
      const gap = sortedGaps[i]!;
      if (gap.offsetX > cursorX) {
        sharedSpanStarts[spanCount] = cursorX;
        sharedSpanEnds[spanCount] = gap.offsetX;
        spanCount += 1;
      }
      if (gap.offsetX + gap.width > cursorX) {
        cursorX = gap.offsetX + gap.width;
      }
    }
  }
  if (goalX + 180 > cursorX) {
    sharedSpanStarts[spanCount] = cursorX;
    sharedSpanEnds[spanCount] = goalX + 180;
    spanCount += 1;
  }

  const platCount = pattern.platforms.length;
  for (let i = 0; i < platCount; i += 1) {
    const p = pattern.platforms[i]!;
    const topY = groundY - p.topOffsetFromGround;
    sharedPlatLeft[i] = p.offsetX;
    sharedPlatRight[i] = p.offsetX + p.width;
    sharedPlatTop[i] = topY;
    sharedPlatBottom[i] = topY + platH;
    sharedPlatDimBit[i] = p.dimension === 'BLUE' ? 0 : 1;
  }

  const hazCount = pattern.hazards.length;
  for (let i = 0; i < hazCount; i += 1) {
    const h = pattern.hazards[i]!;
    const width = h.width ?? HAZARD_FORMATIONS[h.formation ?? 'SINGLE'];
    let leftVisual: number;
    let baseY: number;
    if (h.platformIndex !== undefined) {
      const host = pattern.platforms[h.platformIndex]!;
      leftVisual = host.offsetX + h.offsetX;
      baseY = groundY - host.topOffsetFromGround;
    } else {
      leftVisual = h.offsetX;
      baseY = groundY - h.bottomOffsetFromGround;
    }
    sharedHazLeft[i] = leftVisual + insetX;
    sharedHazRight[i] = leftVisual + width - insetX;
    sharedHazTop[i] = baseY - hitH;
    sharedHazBottom[i] = baseY;
    const dim: HazardDimension = h.dimension;
    sharedHazDimCode[i] = dim === 'SHARED' ? 2 : dim === 'BLUE' ? 0 : 1;
  }

  const maxSteps = Math.ceil((goalX - startX) / dx) + 2;

  const solveFromInitialDimension = (initialDim: Dimension): DimensionRouteResult => {
    let curY = frontierAY;
    let curVy = frontierAVy;
    let curG = frontierAGrounded;
    let curD = frontierADwell;
    let curDim = frontierADim;
    let curCd = frontierACd;

    let nxtY = frontierBY;
    let nxtVy = frontierBVy;
    let nxtG = frontierBGrounded;
    let nxtD = frontierBDwell;
    let nxtDim = frontierBDim;
    let nxtCd = frontierBCd;

    curY[0] = standingY;
    curVy[0] = 0;
    curG[0] = 1;
    curD[0] = minDwellSteps;
    curDim[0] = initialDim === 'BLUE' ? 0 : 1;
    curCd[0] = 0;
    let frontierLen = 1;

    let x = startX;
    let steps = 0;
    let landedInTime = false;

    while (x < goalX && steps < maxSteps) {
      const nextX = x + dx;
      const pLeft = nextX - halfW;
      const pRight = nextX + halfW;
      const inExitLandingWindow =
        nextX >= pattern.width && nextX <= requireGroundedBeforeX;
      sharedSeen.clear();
      let nextLen = 0;

      for (let i = 0; i < frontierLen; i += 1) {
        const sY = curY[i]!;
        const sVy = curVy[i]!;
        const sGrounded = curG[i] === 1;
        const sDwell = curD[i]!;
        const sDim = curDim[i]!;
        const baseCd = Math.max(0, curCd[i]! - cooldownStepMs);

        const canJump = sGrounded && sDwell >= minDwellSteps;
        const canSwitch = baseCd <= 0;

        for (let sw = 0; sw <= (canSwitch ? 1 : 0); sw += 1) {
          const dimBit = sw === 1 ? (sDim === 0 ? 1 : 0) : sDim;
          const cooldownMs = sw === 1 ? cooldownMsTotal : baseCd;

          for (let jp = 0; jp <= (canJump ? 1 : 0); jp += 1) {
            let y = sY;
            let vy = sVy;
            let wasGrounded = sGrounded;
            let dwellSteps = sDwell;

            if (jp === 1) {
              if (edgeMarginPx > 0 && Math.abs(y - standingY) > 1.5) {
                let onSafePlatform = false;
                for (let pi = 0; pi < platCount; pi += 1) {
                  if (
                    sharedPlatDimBit[pi] === dimBit &&
                    Math.abs(y - (sharedPlatTop[pi]! - halfH)) <= 2 &&
                    x >= sharedPlatLeft[pi]! + edgeMarginPx &&
                    x <= sharedPlatRight[pi]! - edgeMarginPx
                  ) {
                    onSafePlatform = true;
                    break;
                  }
                }
                if (!onSafePlatform) continue;
              }
              vy = v0;
              wasGrounded = false;
              dwellSteps = 0;
            }

            const prevBottom = y + halfH;
            const prevTop = y - halfH;

            vy = Math.min(1200, vy + gravity * dt);
            y += vy * dt;

            let pTop = y - halfH;
            let pBottom = y + halfH;
            let grounded = false;
            let failed = false;

            for (let si = 0; si < spanCount; si += 1) {
              if (pRight > sharedSpanStarts[si]! && pLeft < sharedSpanEnds[si]!) {
                if (vy >= 0 && prevBottom <= groundY + 3 && pBottom >= groundY) {
                  y = standingY;
                  vy = 0;
                  grounded = true;
                  pTop = y - halfH;
                  pBottom = y + halfH;
                } else if (pBottom > groundY + 3) {
                  failed = true;
                  break;
                }
              }
            }
            if (failed || pTop > groundY + 96) continue;

            for (let pi = 0; pi < platCount; pi += 1) {
              if (sharedPlatDimBit[pi] !== dimBit) continue;
              if (pRight > sharedPlatLeft[pi]! && pLeft < sharedPlatRight[pi]!) {
                const top = sharedPlatTop[pi]!;
                const bottom = sharedPlatBottom[pi]!;
                if (vy >= 0 && prevBottom <= top + 4 && pBottom >= top) {
                  y = top - halfH;
                  vy = 0;
                  grounded = true;
                  pTop = y - halfH;
                  pBottom = y + halfH;
                } else if (vy < 0 && prevTop >= bottom - 4 && pTop <= bottom) {
                  y = bottom + halfH;
                  vy = 0;
                  pTop = y - halfH;
                  pBottom = y + halfH;
                } else if (pBottom > top + 3 && pTop < bottom - 3) {
                  failed = true;
                  break;
                }
              }
            }
            if (failed) continue;

            for (let hi = 0; hi < hazCount; hi += 1) {
              const hDim = sharedHazDimCode[hi]!;
              if (hDim !== 2 && hDim !== dimBit) continue;
              if (
                pRight > sharedHazLeft[hi]! &&
                pLeft < sharedHazRight[hi]! &&
                pBottom > sharedHazTop[hi]! &&
                pTop < sharedHazBottom[hi]!
              ) {
                failed = true;
                break;
              }
            }
            if (failed) continue;

            if (
              !landedInTime &&
              inExitLandingWindow &&
              grounded &&
              Math.abs(y - standingY) <= 1.5
            ) {
              landedInTime = true;
            }

            const nextDwell = grounded
              ? wasGrounded
                ? Math.min(minDwellSteps, dwellSteps + 1)
                : 1
              : 0;
            const yBucket = Math.max(0, Math.min(1023, Math.round(y * 0.5) + 256));
            const vyBucket = Math.max(0, Math.min(255, Math.round((vy + 1200) / 15)));
            const dwellBit = grounded ? nextDwell : 0;
            const cdBucket = Math.min(7, Math.ceil(cooldownMs / 25));
            const key =
              (yBucket << 14) |
              (vyBucket << 6) |
              (cdBucket << 3) |
              (dwellBit << 1) |
              dimBit;

            if (!sharedSeen.has(key) && nextLen < MAX_FRONTIER_STATES) {
              sharedSeen.add(key);
              nxtY[nextLen] = y;
              nxtVy[nextLen] = vy;
              nxtG[nextLen] = grounded ? 1 : 0;
              nxtD[nextLen] = nextDwell;
              nxtDim[nextLen] = dimBit;
              nxtCd[nextLen] = cooldownMs;
              nextLen += 1;
            }
          }
        }
      }

      if (nextLen === 0) {
        return { passable: false, failedAtX: Math.round(nextX) };
      }

      const tY = curY; curY = nxtY; nxtY = tY;
      const tVy = curVy; curVy = nxtVy; nxtVy = tVy;
      const tG = curG; curG = nxtG; nxtG = tG;
      const tD = curD; curD = nxtD; nxtD = tD;
      const tDim = curDim; curDim = nxtDim; nxtDim = tDim;
      const tCd = curCd; curCd = nxtCd; nxtCd = tCd;
      frontierLen = nextLen;

      x = nextX;
      steps += 1;
    }

    let canFinish = false;
    if (landedInTime) {
      for (let i = 0; i < frontierLen; i += 1) {
        if (curY[i]! <= standingY + 1) {
          canFinish = true;
          break;
        }
      }
    }
    return { passable: canFinish, failedAtX: canFinish ? null : Math.round(x) };
  };

  const fromBlue = solveFromInitialDimension('BLUE');
  if (!fromBlue.passable && !options.evaluateBothDimensions) {
    return {
      passable: false,
      fromBlue,
      fromOrange: { passable: false, failedAtX: null },
    };
  }
  const fromOrange = solveFromInitialDimension('ORANGE');

  return {
    passable: fromBlue.passable && fromOrange.passable,
    fromBlue,
    fromOrange,
  };
}

/**
 * Checks whether collectibles in a pattern retain safe post-pickup clearance at the given speed.
 */
export function isPatternCollectibleFairAtSpeed(
  pattern: ObstaclePattern,
  scrollSpeed: number
): boolean {
  const collectibles = pattern.collectibles;
  if (!collectibles || collectibles.length === 0) {
    return true;
  }

  const effectiveGapPx = Math.max(
    SPAWN_CONFIG.MIN_PATTERN_GAP_PX,
    Math.round(scrollSpeed * DIFFICULTY_CONFIG.MIN_PATTERN_GAP_TIME_SEC)
  );
  const minSafeReactionSec = Math.min(COLLECTIBLE_CONFIG.SAFE_REACTION_WINDOW_SEC, 1.25);

  for (const c of collectibles) {
    const host =
      c.platformIndex !== undefined ? pattern.platforms[c.platformIndex] : undefined;
    const worldCx = host ? host.offsetX + c.offsetX : c.offsetX;
    const runwayPx = pattern.width - worldCx + effectiveGapPx + 20;
    const minReqPx =
      c.type === 'MYSTERY'
        ? scrollSpeed * Math.min(COLLECTIBLE_CONFIG.MYSTERY_REACTION_WINDOW_SEC, 1.38)
        : scrollSpeed * minSafeReactionSec;
    if (runwayPx < minReqPx) {
      return false;
    }
  }

  return true;
}
