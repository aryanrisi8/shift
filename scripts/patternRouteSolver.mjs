/**
 * Deterministic 60Hz physics & collision route solver for SHIFT patterns.
 * Uses exact constants from src/config/constants.ts to evaluate whether a
 * complete sequence has at least one survivable route from approach through exit
 * starting from BOTH BLUE and ORANGE dimensions.
 */
export function evaluatePatternRoutes(pattern, constants, options = {}) {
  const {
    PLAYER_CONFIG,
    PHYSICS_CONFIG,
    WORLD_CONFIG,
    DIMENSION_CONFIG,
    HAZARD_FORMATIONS,
  } = constants;

  const VX = options.scrollSpeed ?? PLAYER_CONFIG.HORIZONTAL_SPEED; // 340 base
  const V0 = PLAYER_CONFIG.JUMP_VELOCITY;    // -570
  const G = PHYSICS_CONFIG.GRAVITY_Y;        // 1500
  const PW = PLAYER_CONFIG.WIDTH;            // 32
  const PH = PLAYER_CONFIG.HEIGHT;           // 32
  const HALF_W = PW / 2;                     // 16
  const HALF_H = PH / 2;                     // 16
  const GROUND_Y = WORLD_CONFIG.GROUND_Y;    // 444
  const PLAT_H = DIMENSION_CONFIG.PLATFORM_HEIGHT; // 20
  const INSET_X = DIMENSION_CONFIG.HAZARD_HITBOX_INSET_X - (options.hazardMarginPx ?? 0); // 8
  const HIT_H = DIMENSION_CONFIG.HAZARD_HITBOX_HEIGHT + (options.hazardMarginPx ?? 0);    // 18
  const COOLDOWN_MS = DIMENSION_CONFIG.SWITCH_COOLDOWN_MS + (options.extraCooldownMs ?? 0); // 100
  const MIN_DWELL_STEPS = options.minDwellSteps ?? 0;
  const EDGE_MARGIN_PX = options.edgeMarginPx ?? 0;

  const dt = options.dt ?? 1 / 60;
  const dx = VX * dt;
  const speedRatio = VX / PLAYER_CONFIG.HORIZONTAL_SPEED;
  const startX =
    options.startX ??
    (options.scrollSpeed !== undefined ? -Math.round(165 * speedRatio) : -120);
  const exitMargin =
    options.exitMarginX ??
    (options.scrollSpeed !== undefined ? Math.round(165 * speedRatio) : 90);
  const goalX = pattern.width + exitMargin;

  // Build ground spans covering [startX - 40, goalX + 160] around pattern gaps.
  const sortedGaps = [...(pattern.gaps ?? [])].sort((a, b) => a.offsetX - b.offsetX);
  const groundSpans = [];
  let gCursor = startX - 40;
  for (const gap of sortedGaps) {
    if (gap.offsetX > gCursor) {
      groundSpans.push({ start: gCursor, end: gap.offsetX });
    }
    gCursor = Math.max(gCursor, gap.offsetX + gap.width);
  }
  if (goalX + 160 > gCursor) {
    groundSpans.push({ start: gCursor, end: goalX + 160 });
  }

  const platforms = pattern.platforms.map((p) => {
    const topY = GROUND_Y - p.topOffsetFromGround;
    return {
      left: p.offsetX,
      right: p.offsetX + p.width,
      topY,
      bottomY: topY + PLAT_H,
      dimension: p.dimension,
    };
  });

  const hazards = pattern.hazards.map((h) => {
    const w = h.width ?? HAZARD_FORMATIONS[h.formation ?? 'SINGLE'];
    let leftVisual;
    let baseY;
    if (h.platformIndex !== undefined) {
      const host = pattern.platforms[h.platformIndex];
      leftVisual = host.offsetX + h.offsetX;
      baseY = GROUND_Y - host.topOffsetFromGround;
    } else {
      leftVisual = h.offsetX;
      baseY = GROUND_Y - h.bottomOffsetFromGround;
    }
    return {
      hitLeft: leftVisual + INSET_X,
      hitRight: leftVisual + w - INSET_X,
      hitTop: baseY - HIT_H,
      hitBottom: baseY,
      dimension: h.dimension,
    };
  });

  function stepState(state, prevX, nextX, jumpNow, switchNow) {
    let { y, vy, grounded, dwellSteps, dim, cooldownMs } = state;
    cooldownMs = Math.max(0, cooldownMs - dt * 1000);

    if (switchNow) {
      if (cooldownMs > 0) return null;
      dim = dim === 'BLUE' ? 'ORANGE' : 'BLUE';
      cooldownMs = COOLDOWN_MS;
    }

    if (jumpNow) {
      if (!grounded || dwellSteps < MIN_DWELL_STEPS) return null;
      if (EDGE_MARGIN_PX > 0 && Math.abs(y - (GROUND_Y - HALF_H)) > 1.5) {
        // Check platform edge margin when jumping off an elevated surface
        const onSafePlat = platforms.some(
          (p) =>
            p.dimension === dim &&
            Math.abs(y - (p.topY - HALF_H)) <= 2 &&
            prevX >= p.left + EDGE_MARGIN_PX &&
            prevX <= p.right - EDGE_MARGIN_PX
        );
        if (!onSafePlat) return null;
      }
      vy = V0;
      grounded = false;
      dwellSteps = 0;
    }

    const prevBottom = y + HALF_H;
    const prevTop = y - HALF_H;
    const wasGrounded = grounded;

    // Arcade Euler step
    vy = Math.min(1200, vy + G * dt);
    y += vy * dt;

    const pLeft = nextX - HALF_W;
    const pRight = nextX + HALF_W;
    let pTop = y - HALF_H;
    let pBottom = y + HALF_H;
    grounded = false;

    // Check ground segments
    for (const seg of groundSpans) {
      if (pRight > seg.start && pLeft < seg.end) {
        if (vy >= 0 && prevBottom <= GROUND_Y + 3 && pBottom >= GROUND_Y) {
          y = GROUND_Y - HALF_H;
          vy = 0;
          grounded = true;
          pTop = y - HALF_H;
          pBottom = y + HALF_H;
        } else if (pBottom > GROUND_Y + 3) {
          // Snagged side wall of pit or embedded below ground
          return null;
        }
      }
    }

    // Fall into abyss check
    if (pTop > GROUND_Y + 96) {
      return null;
    }

    // Check active dimension platforms
    for (const plat of platforms) {
      if (plat.dimension !== dim) continue;
      if (pRight > plat.left && pLeft < plat.right) {
        if (vy >= 0 && prevBottom <= plat.topY + 4 && pBottom >= plat.topY) {
          y = plat.topY - HALF_H;
          vy = 0;
          grounded = true;
          pTop = y - HALF_H;
          pBottom = y + HALF_H;
        } else if (vy < 0 && prevTop >= plat.bottomY - 4 && pTop <= plat.bottomY) {
          y = plat.bottomY + HALF_H;
          vy = 0;
          pTop = y - HALF_H;
          pBottom = y + HALF_H;
        } else if (pBottom > plat.topY + 3 && pTop < plat.bottomY - 3) {
          // Horizontal side impact with active platform slows/blocks player
          return null;
        }
      }
    }

    // Check active dimension & SHARED hazards
    for (const haz of hazards) {
      if (haz.dimension !== 'SHARED' && haz.dimension !== dim) continue;
      if (
        pRight > haz.hitLeft &&
        pLeft < haz.hitRight &&
        pBottom > haz.hitTop &&
        pTop < haz.hitBottom
      ) {
        return null;
      }
    }

    const nextDwell = grounded ? (wasGrounded ? Math.min(MIN_DWELL_STEPS, dwellSteps + 1) : 1) : 0;
    return { y, vy, grounded, dwellSteps: nextDwell, dim, cooldownMs };
  }

  function solveFromInitialDimension(initialDim) {
    let frontier = [
      {
        y: GROUND_Y - HALF_H,
        vy: 0,
        grounded: true,
        dwellSteps: MIN_DWELL_STEPS,
        dim: initialDim,
        cooldownMs: 0,
      },
    ];

    let x = startX;
    let steps = 0;
    const maxSteps = Math.ceil((goalX - startX) / dx) + 2;

    // Ensure at least one surviving state lands grounded on GROUND_Y cleanly within exit window
    const requireGroundedBeforeX = options.requireGroundedBeforeX ?? goalX;
    let landedInTime = false;
    while (x < goalX && steps < maxSteps) {
      const nextX = x + dx;
      const nextMap = new Map();

      for (const s of frontier) {
        const jumpChoices = s.grounded && s.dwellSteps >= MIN_DWELL_STEPS ? [false, true] : [false];
        const switchChoices = s.cooldownMs <= 0 ? [false, true] : [false];

        for (const sw of switchChoices) {
          for (const jp of jumpChoices) {
            const ns = stepState(s, x, nextX, jp, sw);
            if (!ns) continue;
            if (
              nextX >= pattern.width &&
              nextX <= requireGroundedBeforeX &&
              ns.grounded &&
              Math.abs(ns.y - (GROUND_Y - HALF_H)) <= 1.5
            ) {
              landedInTime = true;
            }
            const key = `${Math.round(ns.y / 2)}|${Math.round(ns.vy / 15)}|${ns.grounded ? ns.dwellSteps : 0}|${ns.dim}|${Math.ceil(ns.cooldownMs / 25)}`;
            if (!nextMap.has(key)) {
              nextMap.set(key, ns);
            }
          }
        }
      }

      if (nextMap.size === 0) {
        return { passable: false, failedAtX: Math.round(nextX) };
      }

      frontier = [...nextMap.values()];
      x = nextX;
      steps++;
    }

    const canFinish =
      frontier.some((s) => s.y <= GROUND_Y - HALF_H + 1) && landedInTime;
    return { passable: canFinish, failedAtX: canFinish ? null : Math.round(x) };
  }

  const fromBlue = solveFromInitialDimension('BLUE');
  const fromOrange = solveFromInitialDimension('ORANGE');

  return {
    passable: fromBlue.passable && fromOrange.passable,
    fromBlue,
    fromOrange,
  };
}
