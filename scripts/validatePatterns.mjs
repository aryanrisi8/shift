import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { evaluatePatternRoutes } from './patternRouteSolver.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

class MockBody {
  constructor() {
    this.checkCollision = { none: false, up: true, down: true, left: true, right: true };
    this.enable = true;
    this.moves = true;
  }
  setSize() { return this; }
  setOffset() { return this; }
  setAllowGravity() { return this; }
  setImmovable() { return this; }
  setFriction() { return this; }
  setVelocity() { return this; }
  updateFromGameObject() {}
}

class MockTileSprite {
  constructor(scene, x, y, width, height, textureKey) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.textureKey = textureKey;
    this.body = null;
    this.alpha = 1;
    this.depth = 0;
  }
  setOrigin() { return this; }
  setAlpha(a) { this.alpha = a; return this; }
  setDepth(d) { this.depth = d; return this; }
}

const phaserMock = {
  GameObjects: {
    TileSprite: MockTileSprite,
  },
};

function loadTsModule(relPath, cache = {}) {
  const abs = path.resolve(projectRoot, relPath);
  if (cache[abs]) return cache[abs].exports;

  const src = fs.readFileSync(abs, 'utf8');
  const jsEsm = stripTypeScriptTypes(src, { mode: 'transform' });

  const cjsCode = jsEsm
    .replace(/import\s+([A-Za-z0-9_]+)\s+from\s+['"]([^'"]+)['"];?/g, (_, name, spec) => {
      return `const ${name} = require('${spec}');`;
    })
    .replace(/import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"];?/g, (_, names, spec) => {
      const cleaned = names
        .split(',')
        .map((n) => n.trim())
        .filter((n) => n && !n.startsWith('type '))
        .map((n) => n.replace(/\s+as\s+/, ': '))
        .join(', ');
      return cleaned ? `const { ${cleaned} } = require('${spec}');` : '';
    })
    .replace(/import\s+type\s+[^;]+;/g, '')
    .replace(/export\s+type\s+\{[^}]+\};?/g, '')
    .replace(/export\s+(const|class|function)\s+/g, (_, kw) => `${kw} `)
    .concat(
      '\n;' +
        [...jsEsm.matchAll(/export\s+(?:const|class|function)\s+([A-Za-z0-9_]+)/g)]
          .map((m) => `exports.${m[1]} = ${m[1]};`)
          .join('\n')
    );

  const mod = { exports: {} };
  cache[abs] = mod;
  const localRequire = (req) => {
    if (req === 'phaser') {
      return phaserMock;
    }
    if (req.startsWith('.')) {
      const target = path.resolve(path.dirname(abs), req + '.ts');
      return loadTsModule(path.relative(projectRoot, target), cache);
    }
    throw new Error(`Unsupported external require in validator: ${req}`);
  };

  const fn = new Function('exports', 'require', 'module', cjsCode);
  fn(mod.exports, localRequire, mod);
  return mod.exports;
}

const cache = {};
const constants = loadTsModule('src/config/constants.ts', cache);
const { OBSTACLE_PATTERNS } = loadTsModule('src/config/patterns.ts', cache);
const { resolvePatternGeometryForSpeed } = loadTsModule('src/config/patternGeometry.ts', cache);
const { PatternGenerator } = loadTsModule('src/systems/PatternGenerator.ts', cache);
const { DimensionHazard } = loadTsModule('src/entities/DimensionHazard.ts', cache);

const {
  PLAYER_CONFIG,
  PHYSICS_CONFIG,
  DIMENSION_CONFIG,
  SPAWN_CONFIG,
  WORLD_CONFIG,
  COLLECTIBLE_CONFIG,
  PLATFORM_WIDTHS,
  PLATFORM_ELEVATIONS,
  HAZARD_FORMATIONS,
  TEXTURE_KEYS,
} = constants;

const G = PHYSICS_CONFIG.GRAVITY_Y;
const V0 = Math.abs(PLAYER_CONFIG.JUMP_VELOCITY);
const VX = WORLD_CONFIG.SCROLL_SPEED;
const PLAYER_W = PLAYER_CONFIG.WIDTH;
const PLAYER_H = PLAYER_CONFIG.HEIGHT;
const PLATFORM_H = DIMENSION_CONFIG.PLATFORM_HEIGHT;
const HAZARD_H = DIMENSION_CONFIG.HAZARD_HEIGHT;
const HAZARD_HIT_H = DIMENSION_CONFIG.HAZARD_HITBOX_HEIGHT;
const HAZARD_INSET_X = DIMENSION_CONFIG.HAZARD_HITBOX_INSET_X;

const MAX_JUMP_APEX = (V0 * V0) / (2 * G);

function maxGroundJumpHitboxWidth(clearanceHeight) {
  const disc = V0 * V0 - 2 * G * clearanceHeight;
  if (disc <= 0) return 0;
  const airWindowSec = (2 * Math.sqrt(disc)) / G;
  return VX * airWindowSec - PLAYER_W;
}

function maxPlatformReach(dy) {
  if (dy > MAX_JUMP_APEX) return -Infinity;
  const disc = V0 * V0 - 2 * G * dy;
  const tLand = (V0 + Math.sqrt(Math.max(0, disc))) / G;
  return VX * tLand;
}

const MAX_GROUND_SPIKE_HITBOX = maxGroundJumpHitboxWidth(HAZARD_HIT_H);
const MAX_SINGLE_JUMP_GAP = Math.floor(VX * ((2 * V0) / G) - PLAYER_W - 12);

// 0. Verify DimensionHazard runtime behaviour for SHARED, BLUE, and ORANGE
{
  const mockScene = {
    add: { existing: () => {} },
    physics: { add: { existing: (o) => { o.body = new MockBody(); } } },
  };
  const shared = new DimensionHazard(mockScene, 100, 400, 36, 'SHARED');
  const blue = new DimensionHazard(mockScene, 100, 400, 36, 'BLUE');
  const orange = new DimensionHazard(mockScene, 100, 400, 36, 'ORANGE');

  assert.equal(shared.textureKey, TEXTURE_KEYS.HAZARD_SHARED);

  shared.setActiveDimension('BLUE');
  blue.setActiveDimension('BLUE');
  orange.setActiveDimension('BLUE');
  assert.equal(shared.isDimensionActive(), true);
  assert.equal(shared.body.checkCollision.none, false);
  assert.equal(shared.alpha, 1);
  assert.equal(blue.isDimensionActive(), true);
  assert.equal(orange.isDimensionActive(), false);

  shared.setActiveDimension('ORANGE');
  blue.setActiveDimension('ORANGE');
  orange.setActiveDimension('ORANGE');
  assert.equal(shared.isDimensionActive(), true);
  assert.equal(shared.body.checkCollision.none, false);
  assert.equal(shared.alpha, 1);
  assert.equal(blue.isDimensionActive(), false);
  assert.equal(orange.isDimensionActive(), true);
}

const errors = [];
const ids = new Set();
const names = new Set();
const signatures = new Set();

const stats = {
  totalPatterns: OBSTACLE_PATTERNS.length,
  categoryCounts: { JUMP: 0, SWITCH: 0, COMBINATION: 0, RECOVERY: 0 },
  categoryProportionsPct: {},
  elevationCounts: { LOW: 0, MID: 0, HIGH: 0, SKY: 0, APEX: 0, OTHER: 0 },
  platformSizes: { SHORT: 0, MEDIUM: 0, LONG: 0 },
  hazardDimensions: { SHARED: 0, BLUE: 0, ORANGE: 0 },
  hazardFormations: { SINGLE: 0, SHORT_STRIP: 0, MEDIUM_STRIP: 0, LONG_STRIP: 0 },
  sameDimPlatformHazards: 0,
  crossDimPlatformHazards: 0,
  sharedPlatformHazards: 0,
  gapPatterns: 0,
  totalGaps: 0,
  rewardPatterns: 0,
  collectibleCounts: {
    HEART: 0,
    SHIELD: 0,
    INVINCIBILITY: 0,
    MULTIPLIER_2X: 0,
    WINGS: 0,
    MYSTERY: 0,
  },
};

const elevationLookup = new Map(
  Object.entries(PLATFORM_ELEVATIONS).map(([name, val]) => [val, name])
);

function isPitBridgedByPlatforms(platforms, pit) {
  const plats = [...platforms]
    .map((p, idx) => ({ ...p, idx, end: p.offsetX + p.width }))
    .sort((a, b) => a.offsetX - b.offsetX);
  if (plats.length === 0) return false;

  const visited = new Set();
  const queue = [];

  for (let i = 0; i < plats.length; i++) {
    const p = plats[i];
    if (p.topOffsetFromGround <= MAX_JUMP_APEX - 4) {
      const reachFromGround = maxPlatformReach(p.topOffsetFromGround) - 16;
      if (p.offsetX <= pit.start + 30 || p.offsetX <= pit.start - 8 + reachFromGround) {
        visited.add(i);
        queue.push(i);
      }
    }
  }

  while (queue.length > 0) {
    const curIdx = queue.shift();
    const cur = plats[curIdx];
    const dropReach = maxPlatformReach(-cur.topOffsetFromGround) - 20;
    if (cur.end >= pit.end - 36 || (cur.end >= pit.start && cur.end + dropReach >= pit.end + 16)) {
      return true;
    }
    for (let j = 0; j < plats.length; j++) {
      if (visited.has(j)) continue;
      const next = plats[j];
      if (next.offsetX <= cur.offsetX) continue;
      const dy = next.topOffsetFromGround - cur.topOffsetFromGround;
      const gap = next.offsetX - cur.end;
      const reach = maxPlatformReach(dy);
      if (dy <= MAX_JUMP_APEX - 4 && gap <= reach + 12) {
        visited.add(j);
        queue.push(j);
      }
    }
  }
  return false;
}

function canTraverseSingleDimensionWithoutSwitching(pat, dim) {
  // Returns true only if a player locked to `dim` can survive by jumping alone (no switching).
  const dimPlatforms = pat.platforms.filter((p) => p.dimension === dim);
  const groundHazards = pat.hazards
    .filter((h) => h.platformIndex === undefined)
    .map((h) => {
      const w = HAZARD_FORMATIONS[h.formation ?? 'SINGLE'];
      return {
        start: h.offsetX,
        end: h.offsetX + w,
        hitboxW: Math.max(16, w - HAZARD_INSET_X * 2),
        dimension: h.dimension,
      };
    });

  for (const h of groundHazards) {
    const activeInDim = h.dimension === 'SHARED' || h.dimension === dim;
    if (!activeInDim) continue;
    if (h.hitboxW > MAX_GROUND_SPIKE_HITBOX && !isPitBridgedByPlatforms(dimPlatforms, h)) {
      return false;
    }
  }

  for (const g of pat.gaps ?? []) {
    if (
      g.width > MAX_SINGLE_JUMP_GAP &&
      !isPitBridgedByPlatforms(dimPlatforms, { start: g.offsetX, end: g.offsetX + g.width })
    ) {
      return false;
    }
  }

  return true;
}

function canBypassOnGroundBySwitchingAlone(pat) {
  if ((pat.gaps ?? []).length > 0) {
    return false;
  }

  const groundHazards = pat.hazards
    .filter((h) => h.platformIndex === undefined)
    .map((h) => {
      const w = HAZARD_FORMATIONS[h.formation ?? 'SINGLE'];
      return { start: h.offsetX, end: h.offsetX + w, dimension: h.dimension };
    });

  // Any SHARED ground hazard makes ground-switch-only impossible
  if (groundHazards.some((h) => h.dimension === 'SHARED')) {
    return false;
  }

  // Tightly coupled BLUE + ORANGE ground hazards (< 140px start-to-start) block ground-switch-only
  for (let i = 0; i < groundHazards.length; i++) {
    for (let j = i + 1; j < groundHazards.length; j++) {
      const a = groundHazards[i];
      const b = groundHazards[j];
      if (a.dimension !== b.dimension && Math.abs(a.start - b.start) < 160) {
        return false;
      }
    }
  }

  return true;
}

for (const pat of OBSTACLE_PATTERNS) {
  stats.categoryCounts[pat.category]++;

  if (ids.has(pat.id)) errors.push(`Duplicate pattern id: ${pat.id}`);
  ids.add(pat.id);

  if (names.has(pat.name)) errors.push(`Duplicate pattern name: ${pat.name}`);
  names.add(pat.name);

  const sig = JSON.stringify({
    w: pat.width,
    p: pat.platforms.map((p) => [p.offsetX, p.topOffsetFromGround, p.width, p.dimension]),
    h: pat.hazards.map((h) => [
      h.offsetX,
      h.bottomOffsetFromGround,
      h.dimension,
      h.formation ?? 'SINGLE',
      h.platformIndex ?? null,
    ]),
    g: (pat.gaps ?? []).map((g) => [g.offsetX, g.width]),
    c: (pat.collectibles ?? []).map((c) => [c.offsetX, c.heightAboveSurface, c.type, c.platformIndex ?? null]),
  });
  if (signatures.has(sig)) errors.push(`Duplicate pattern geometry: ${pat.id}`);
  signatures.add(sig);

  // 1. Validate platforms & elevation reachability
  for (let i = 0; i < pat.platforms.length; i++) {
    const p = pat.platforms[i];
    if (p.offsetX < 0 || p.offsetX + p.width > pat.width) {
      errors.push(`[${pat.id}] Platform ${i} out of bounds [0, ${pat.width}]`);
    }
    if (p.width < 88) {
      errors.push(`[${pat.id}] Platform ${i} width (${p.width}px) < 88px`);
    }

    if (p.width <= PLATFORM_WIDTHS.SHORT + 16) stats.platformSizes.SHORT++;
    else if (p.width <= PLATFORM_WIDTHS.MEDIUM + 32) stats.platformSizes.MEDIUM++;
    else stats.platformSizes.LONG++;

    const tierName = elevationLookup.get(p.topOffsetFromGround) ?? 'OTHER';
    stats.elevationCounts[tierName]++;

    if (p.topOffsetFromGround > 96) {
      let feasible = false;
      for (let j = 0; j < pat.platforms.length; j++) {
        if (i === j) continue;
        const src = pat.platforms[j];
        if (src.offsetX >= p.offsetX) continue;
        const dy = p.topOffsetFromGround - src.topOffsetFromGround;
        const gap = p.offsetX - (src.offsetX + src.width);
        const reach = maxPlatformReach(dy);
        if (dy <= MAX_JUMP_APEX - 4 && gap <= reach + 12) {
          feasible = true;
          break;
        }
      }
      if (!feasible) {
        errors.push(`[${pat.id}] Platform ${i} (top=${p.topOffsetFromGround}) unreachable`);
      }
    }
  }

  // 2. Platform spacing & overlap
  for (let i = 0; i < pat.platforms.length; i++) {
    for (let j = i + 1; j < pat.platforms.length; j++) {
      const a = pat.platforms[i];
      const b = pat.platforms[j];
      const overlapX = a.offsetX < b.offsetX + b.width && b.offsetX < a.offsetX + a.width;
      const vertDiff = Math.abs(a.topOffsetFromGround - b.topOffsetFromGround);

      if (overlapX) {
        if (a.dimension === b.dimension && vertDiff < PLAYER_H + PLATFORM_H + 4) {
          errors.push(`[${pat.id}] Same-dim platforms ${i}&${j} too close vertically (${vertDiff}px)`);
        } else if (vertDiff < 22) {
          errors.push(`[${pat.id}] Cross-dim platforms ${i}&${j} overlap visually (${vertDiff}px)`);
        }
      } else if (vertDiff < 24) {
        const left = a.offsetX < b.offsetX ? a : b;
        const right = a.offsetX < b.offsetX ? b : a;
        const gap = right.offsetX - (left.offsetX + left.width);
        if (gap < 44) {
          errors.push(`[${pat.id}] Same-level platforms ${i}&${j} gap too small (${gap}px)`);
        }
      }
    }
  }

  const groundHazards = [];
  for (let i = 0; i < pat.hazards.length; i++) {
    const h = pat.hazards[i];
    if (h.platformIndex !== undefined) continue;
    const w = HAZARD_FORMATIONS[h.formation ?? 'SINGLE'];
    groundHazards.push({
      index: i,
      start: h.offsetX,
      end: h.offsetX + w,
      width: w,
      hitboxW: Math.max(16, w - HAZARD_INSET_X * 2),
      dimension: h.dimension,
      bottomOffsetFromGround: h.bottomOffsetFromGround,
    });
  }

  // 3. Validate hazards
  const mountedByPlatform = new Map();
  for (let i = 0; i < pat.hazards.length; i++) {
    const h = pat.hazards[i];
    const formation = h.formation ?? 'SINGLE';
    const width = HAZARD_FORMATIONS[formation];
    if (!width) {
      errors.push(`[${pat.id}] Unknown hazard formation: ${formation}`);
      continue;
    }
    stats.hazardFormations[formation]++;
    stats.hazardDimensions[h.dimension]++;
    const hitboxW = Math.max(16, width - HAZARD_INSET_X * 2);

    if (h.platformIndex !== undefined) {
      const host = pat.platforms[h.platformIndex];
      if (!host) {
        errors.push(`[${pat.id}] Hazard ${i} invalid platformIndex ${h.platformIndex}`);
        continue;
      }
      if (h.offsetX < 0 || h.offsetX + width > host.width) {
        errors.push(`[${pat.id}] Platform hazard ${i} exceeds host bounds [0, ${host.width}]`);
      }

      if (h.dimension === 'SHARED') {
        stats.sharedPlatformHazards++;
        if (h.offsetX < 112) {
          errors.push(`[${pat.id}] Shared platform hazard ${i} entry runway (${h.offsetX}px) < 112px`);
        }
      } else if (h.dimension !== host.dimension) {
        stats.crossDimPlatformHazards++;
        if (host.topOffsetFromGround < 58) {
          errors.push(`[${pat.id}] Cross-dim host platform ${h.platformIndex} too low`);
        }
        const dropTrap = groundHazards.some(
          (g) =>
            (g.dimension === h.dimension || g.dimension === 'SHARED') &&
            g.end > host.offsetX - 20 &&
            g.start < host.offsetX + host.width + 60 &&
            !(g.dimension === 'SHARED' && h.offsetX >= 56) // Safe if jumping off host, unsafe only if direct trap
        );
        if (dropTrap && groundHazards.some((g) => g.dimension === h.dimension && g.end > host.offsetX - 20 && g.start < host.offsetX + host.width + 60)) {
          errors.push(`[${pat.id}] Cross-dim hazard ${i} drops over same-dim ground spike`);
        }
      } else {
        stats.sameDimPlatformHazards++;
        if (h.offsetX < 112) {
          errors.push(`[${pat.id}] Same-dim platform hazard ${i} entry runway (${h.offsetX}px) < 112px`);
        }
      }

      if ((h.dimension === host.dimension || h.dimension === 'SHARED') && hitboxW > 130) {
        errors.push(`[${pat.id}] Platform hazard ${i} too wide (${hitboxW}px) on platform`);
      }

      const list = mountedByPlatform.get(h.platformIndex) ?? [];
      list.push({ start: h.offsetX, end: h.offsetX + width });
      mountedByPlatform.set(h.platformIndex, list);
    } else {
      if (h.offsetX < 0 || h.offsetX + width > pat.width) {
        errors.push(`[${pat.id}] Ground hazard ${i} out of bounds [0, ${pat.width}]`);
      }
      if (pat.width - (h.offsetX + width) < 24) {
        errors.push(`[${pat.id}] Ground hazard ${i} exit margin < 24px`);
      }

      for (const p of pat.platforms) {
        const blocksCeiling = p.dimension === h.dimension || h.dimension === 'SHARED';
        const isUnjumpableFloor = hitboxW > MAX_GROUND_SPIKE_HITBOX;
        if (
          !isUnjumpableFloor &&
          blocksCeiling &&
          h.bottomOffsetFromGround === 0 &&
          h.offsetX + width > p.offsetX - 10 &&
          h.offsetX < p.offsetX + p.width + 10 &&
          p.topOffsetFromGround < 96
        ) {
          // Safe only if an alternate dimension platform bypass exists or dual decks allow running above
          const hasDualDeck = pat.platforms.some(
            (alt) => alt.dimension !== p.dimension && alt.offsetX <= h.offsetX
          );
          if (!hasDualDeck) {
            errors.push(`[${pat.id}] Low ceiling above jumpable ground hazard ${i}`);
          }
        }
      }
    }
  }

  for (const [pIdx, list] of mountedByPlatform.entries()) {
    list.sort((a, b) => a.start - b.start);
    for (let k = 1; k < list.length; k++) {
      if (list[k].start < list[k - 1].end) {
        errors.push(`[${pat.id}] Overlapping hazards on platform ${pIdx}`);
      }
    }
  }

  groundHazards.sort((a, b) => a.start - b.start);
  for (let i = 0; i < groundHazards.length; i++) {
    const cur = groundHazards[i];
    const curIsBridgedPit = cur.hitboxW > MAX_GROUND_SPIKE_HITBOX && isPitBridgedByPlatforms(pat.platforms, cur);
    if (cur.hitboxW > MAX_GROUND_SPIKE_HITBOX) {
      const hasOppositeClearance = !groundHazards.some(
        (other) =>
          other !== cur &&
          other.dimension !== cur.dimension &&
          other.end > cur.start - 180 &&
          other.start < cur.end + 180
      );
      if (cur.dimension === 'SHARED' && !curIsBridgedPit) {
        errors.push(`[${pat.id}] SHARED LONG_STRIP hazard ${cur.index} has no platform overpass!`);
      } else if (!hasOppositeClearance && !curIsBridgedPit) {
        errors.push(`[${pat.id}] LONG_STRIP hazard ${cur.index} lacks switch or overpass`);
      }
    }

    if (i > 0) {
      const prev = groundHazards[i - 1];
      const prevIsBridgedPit = prev.hitboxW > MAX_GROUND_SPIKE_HITBOX && isPitBridgedByPlatforms(pat.platforms, prev);
      if (cur.start < prev.end) {
        errors.push(`[${pat.id}] Overlapping ground hazards ${prev.index} & ${cur.index}`);
      } else if (!curIsBridgedPit && !prevIsBridgedPit) {
        const edgeGap = cur.start - prev.end;
        const combinedHitboxSpan = cur.end - prev.start - HAZARD_INSET_X * 2;
        if (combinedHitboxSpan > 184 && edgeGap < 200) {
          errors.push(`[${pat.id}] Awkward hazard gap (${edgeGap}px edge gap, ${combinedHitboxSpan}px span)`);
        }
      }
    }
  }

  // 3b. Ground gap physics, spacing & hazard interaction checks
  const patGaps = [...(pat.gaps ?? [])].sort((a, b) => a.offsetX - b.offsetX);
  if (patGaps.length > 0) {
    stats.gapPatterns++;
    stats.totalGaps += patGaps.length;
  }
  for (let i = 0; i < patGaps.length; i++) {
    const gap = patGaps[i];
    const gapEnd = gap.offsetX + gap.width;
    if (gap.width < 64) {
      errors.push(`[${pat.id}] Gap ${i} too narrow (${gap.width}px)`);
    }
    if (gap.offsetX < 24 || gapEnd > pat.width - 24) {
      errors.push(`[${pat.id}] Gap ${i} [${gap.offsetX}, ${gapEnd}] violates 24px pattern margins [0, ${pat.width}]`);
    }
    if (i > 0) {
      const prevGap = patGaps[i - 1];
      const prevEnd = prevGap.offsetX + prevGap.width;
      const groundRunway = gap.offsetX - prevEnd;
      if (groundRunway < 120) {
        errors.push(`[${pat.id}] Ground runway between gaps ${i - 1}&${i} too short (${groundRunway}px)`);
      }
    }
    const crossable =
      gap.width <= MAX_SINGLE_JUMP_GAP ||
      isPitBridgedByPlatforms(pat.platforms, { start: gap.offsetX, end: gapEnd });
    if (!crossable) {
      errors.push(`[${pat.id}] Gap ${i} (width=${gap.width}px) is neither single-jump crossable nor platform-bridged`);
    }
    for (const h of groundHazards) {
      if (h.end > gap.offsetX - 24 && h.start < gapEnd + 24) {
        errors.push(`[${pat.id}] Ground hazard ${h.index} encroaches on gap ${i}`);
      }
    }
  }

  // 3c. Collectible placement bounds, hazard safety & speed-scaled reaction window
  const patCollectibles = pat.collectibles ?? [];
  if (patCollectibles.length > 0) {
    stats.rewardPatterns++;
  }
  const minBuffReactionPx = VX * COLLECTIBLE_CONFIG.SAFE_REACTION_WINDOW_SEC;
  const minMysteryReactionPx = VX * COLLECTIBLE_CONFIG.MYSTERY_REACTION_WINDOW_SEC;

  for (let i = 0; i < patCollectibles.length; i++) {
    const c = patCollectibles[i];
    stats.collectibleCounts[c.type]++;
    if (c.heightAboveSurface < 20 || c.heightAboveSurface > MAX_JUMP_APEX + 16) {
      errors.push(`[${pat.id}] Collectible ${i} height (${c.heightAboveSurface}px) unreachable`);
    }

    let worldCx = c.offsetX;
    let worldCyFromGround = c.heightAboveSurface;
    let host = null;

    if (c.platformIndex !== undefined) {
      host = pat.platforms[c.platformIndex];
      if (!host) {
        errors.push(`[${pat.id}] Collectible ${i} invalid platformIndex ${c.platformIndex}`);
        continue;
      } else if (c.offsetX < 12 || c.offsetX > host.width - 12) {
        errors.push(`[${pat.id}] Collectible ${i} offsetX (${c.offsetX}) outside host platform [0, ${host.width}]`);
      }
      worldCx = host.offsetX + c.offsetX;
      worldCyFromGround = host.topOffsetFromGround + c.heightAboveSurface;
    } else if (c.offsetX < 16 || c.offsetX > pat.width - 16) {
      errors.push(`[${pat.id}] Ground collectible ${i} out of bounds [0, ${pat.width}]`);
    }

    // Never place collectible overlapping or dangerously close to any hazard hitbox
    const colHalf = COLLECTIBLE_CONFIG.HITBOX_SIZE / 2;
    for (let hIdx = 0; hIdx < pat.hazards.length; hIdx++) {
      const h = pat.hazards[hIdx];
      const hw = HAZARD_FORMATIONS[h.formation ?? 'SINGLE'];
      const hHost = h.platformIndex !== undefined ? pat.platforms[h.platformIndex] : null;
      const hLeft = (hHost ? hHost.offsetX : 0) + h.offsetX + HAZARD_INSET_X - 12;
      const hRight = (hHost ? hHost.offsetX : 0) + h.offsetX + hw - HAZARD_INSET_X + 12;
      const hBottom = hHost ? hHost.topOffsetFromGround : h.bottomOffsetFromGround;
      const hTop = hBottom + HAZARD_HIT_H + 12;

      if (
        worldCx + colHalf > hLeft &&
        worldCx - colHalf < hRight &&
        worldCyFromGround + colHalf > hBottom &&
        worldCyFromGround - colHalf < hTop
      ) {
        errors.push(`[${pat.id}] Collectible ${i} overlaps or sits dangerously close to hazard ${hIdx}`);
      }
    }

    // Calculate reaction runway from pickup point using dynamic scroll speed
    const requiredReactionPx =
      c.type === 'MYSTERY' ? minMysteryReactionPx : minBuffReactionPx;
    const crossPatternRunwayPx = pat.width - worldCx + SPAWN_CONFIG.MIN_PATTERN_GAP_PX + 20;
    if (crossPatternRunwayPx < requiredReactionPx) {
      errors.push(
        `[${pat.id}] Collectible ${i} (${c.type}) reaction runway ${Math.round(crossPatternRunwayPx)}px < required ${Math.round(requiredReactionPx)}px (${requiredReactionPx / VX}s @ ${VX}px/s)`
      );
    }

    // No intra-pattern hazard/gap threat after collectible before safe reaction window expires
    const dropAnchorX = host ? host.offsetX + host.width : worldCx;
    for (const gh of groundHazards) {
      const beneathAlreadyClearedHost = host && gh.end <= host.offsetX + host.width + 24;
      if (!beneathAlreadyClearedHost && gh.end > worldCx && gh.start < worldCx + requiredReactionPx) {
        errors.push(`[${pat.id}] Collectible ${i} has ground hazard ${gh.index} inside reaction window`);
      }
    }
    for (let gIdx = 0; gIdx < patGaps.length; gIdx++) {
      const gap = patGaps[gIdx];
      const gapEnd = gap.offsetX + gap.width;
      const beneathHost = host && gapEnd <= host.offsetX + host.width + 32;
      if (!beneathHost && gapEnd > dropAnchorX - 12 && gap.offsetX < worldCx + requiredReactionPx) {
        errors.push(`[${pat.id}] Collectible ${i} drop landing hits ground gap ${gIdx}`);
      }
    }
  }

  // 4. Behavioural category validation (verify patterns genuinely enforce their category!)
  if (pat.category === 'RECOVERY') {
    if (pat.hazards.length > 0) {
      errors.push(`[${pat.id}] RECOVERY pattern must have 0 hazards`);
    }
  } else if (pat.category === 'JUMP') {
    if (canBypassOnGroundBySwitchingAlone(pat)) {
      errors.push(`[${pat.id}] JUMP pattern can be bypassed on ground by switching alone`);
    }
    if (!canTraverseSingleDimensionWithoutSwitching(pat, 'BLUE') || !canTraverseSingleDimensionWithoutSwitching(pat, 'ORANGE')) {
      errors.push(`[${pat.id}] JUMP pattern unexpectedly forces a dimension switch`);
    }
  } else if (pat.category === 'SWITCH') {
    const hasDimContent =
      pat.platforms.length > 0 ||
      pat.hazards.some((h) => h.dimension === 'BLUE' || h.dimension === 'ORANGE');
    if (!hasDimContent) {
      errors.push(`[${pat.id}] SWITCH pattern lacks BLUE/ORANGE content`);
    }
    if (pat.hazards.some((h) => h.dimension === 'SHARED')) {
      errors.push(`[${pat.id}] SWITCH pattern should not contain SHARED jump hazards`);
    }
  } else if (pat.category === 'COMBINATION') {
    const groundSwitchBypass = canBypassOnGroundBySwitchingAlone(pat);
    const blueOnlyPassable = canTraverseSingleDimensionWithoutSwitching(pat, 'BLUE');
    const orangeOnlyPassable = canTraverseSingleDimensionWithoutSwitching(pat, 'ORANGE');

    if (groundSwitchBypass) {
      errors.push(`[${pat.id}] COMBINATION pattern can be bypassed on ground by switching alone (does not require jump)`);
    }
    if (blueOnlyPassable && orangeOnlyPassable) {
      errors.push(`[${pat.id}] COMBINATION pattern is passable in BOTH fixed dimensions without switching`);
    }
  }

  // 5. Complete sequence physics route validation (compositional startX=-75, grounded exit <= width+165)
  const routeOptsExact = {
    startX: -75,
    exitMarginX: 165,
    requireGroundedBeforeX: pat.width + 165,
  };
  const routeExact = evaluatePatternRoutes(pat, constants, routeOptsExact);
  if (!routeExact.passable) {
    errors.push(
      `[${pat.id}] Unreachable or unsafe exit from x=-75 under exact physics (BLUE:${routeExact.fromBlue.passable}@${routeExact.fromBlue.failedAtX}, ORANGE:${routeExact.fromOrange.passable}@${routeExact.fromOrange.failedAtX})`
    );
  } else {
    const routeFair = evaluatePatternRoutes(pat, constants, {
      ...routeOptsExact,
      hazardMarginPx: 5,
      extraCooldownMs: 45,
      minDwellSteps: 3,
      edgeMarginPx: 6,
    });
    if (!routeFair.passable) {
      errors.push(
        `[${pat.id}] Tight/unfair route fails 5px/45ms fairness margin from x=-75 (BLUE:${routeFair.fromBlue.passable}@${routeFair.fromBlue.failedAtX}, ORANGE:${routeFair.fromOrange.passable}@${routeFair.fromOrange.failedAtX})`
      );
    }
  }
}

for (const [cat, count] of Object.entries(stats.categoryCounts)) {
  stats.categoryProportionsPct[cat] = Number(((count / stats.totalPatterns) * 100).toFixed(1));
}

// 5. Multi-seed generator simulations (5 seeds x 2,000 patterns = 10,000 draws)
const seeds = [101, 2026, 4242, 7777, 99999];
const simResults = {};
for (const seed of seeds) {
  const gen = new PatternGenerator({ seed });
  const seen = new Set();
  const encounterCounts = { JUMP: 0, SWITCH: 0, COMBINATION: 0, RECOVERY: 0 };
  let consecutiveSameId = 0;
  let consecutiveHigh = 0;
  let maxSameCatStreak = 1;
  let curCatStreak = 1;
  let boundaryGapViolations = 0;
  let gapPatternEncounters = 0;
  let rewardPatternEncounters = 0;
  const collectibleEncounters = {
    HEART: 0,
    SHIELD: 0,
    INVINCIBILITY: 0,
    MULTIPLIER_2X: 0,
    WINGS: 0,
    MYSTERY: 0,
  };
  let lastRewardIdx = -Infinity;
  let lastHeartIdx = -Infinity;
  let minRewardGap = Infinity;
  let minHeartGap = Infinity;
  let prev = null;

  for (let i = 0; i < 2000; i++) {
    const pat = gen.nextPattern();
    seen.add(pat.id);
    encounterCounts[pat.category]++;
    if ((pat.gaps ?? []).length > 0) gapPatternEncounters++;
    if ((pat.collectibles ?? []).length > 0) {
      rewardPatternEncounters++;
      if (Number.isFinite(lastRewardIdx)) {
        minRewardGap = Math.min(minRewardGap, i - lastRewardIdx - 1);
      }
      lastRewardIdx = i;
      for (const c of pat.collectibles) {
        collectibleEncounters[c.type]++;
        if (c.type === 'HEART') {
          if (Number.isFinite(lastHeartIdx)) {
            minHeartGap = Math.min(minHeartGap, i - lastHeartIdx - 1);
          }
          lastHeartIdx = i;
        }
      }
    }
    if (prev) {
      if (pat.id === prev.id) consecutiveSameId++;
      if (pat.intensity === 'HIGH' && prev.intensity === 'HIGH') consecutiveHigh++;
      if (pat.category === prev.category) {
        curCatStreak++;
        if (curCatStreak > maxSameCatStreak) maxSameCatStreak = curCatStreak;
      } else {
        curCatStreak = 1;
      }
      const prevG = prev.hazards.filter((h) => h.platformIndex === undefined);
      const curG = pat.hazards.filter((h) => h.platformIndex === undefined);
      if (prevG.length > 0 && curG.length > 0) {
        const lastEnd = Math.max(
          ...prevG.map((h) => h.offsetX + (h.width ?? HAZARD_FORMATIONS[h.formation ?? 'SINGLE']))
        );
        const firstStart = Math.min(...curG.map((h) => h.offsetX));
        const gap = prev.width - lastEnd + SPAWN_CONFIG.MIN_PATTERN_GAP_PX + firstStart;
        if (gap < 240) boundaryGapViolations++;
      }
    }
    prev = pat;
  }

  const ordinaryBuffsTotal =
    collectibleEncounters.SHIELD +
    collectibleEncounters.INVINCIBILITY +
    collectibleEncounters.MULTIPLIER_2X +
    collectibleEncounters.WINGS +
    collectibleEncounters.MYSTERY;
  const wingsSharePct =
    ordinaryBuffsTotal > 0
      ? Number(((collectibleEncounters.WINGS / ordinaryBuffsTotal) * 100).toFixed(1))
      : 0;

  simResults[seed] = {
    uniqueUsed: seen.size,
    consecutiveSameId,
    consecutiveHigh,
    maxSameCatStreak,
    boundaryGapViolations,
    gapPatternPct: Number(((gapPatternEncounters / 2000) * 100).toFixed(1)),
    rewardPatternPct: Number(((rewardPatternEncounters / 2000) * 100).toFixed(1)),
    minRewardGap,
    minHeartGap,
    wingsShareOfBuffsPct: wingsSharePct,
    collectibleEncounters,
    encounterPct: Object.fromEntries(
      Object.entries(encounterCounts).map(([k, v]) => [k, Number(((v / 2000) * 100).toFixed(1))])
    ),
  };

  if (minRewardGap < COLLECTIBLE_CONFIG.MIN_PATTERNS_BETWEEN_REWARDS) {
    errors.push(`Seed ${seed} violated reward spacing (${minRewardGap})`);
  }
  if (Number.isFinite(minHeartGap) && minHeartGap < COLLECTIBLE_CONFIG.MIN_PATTERNS_BETWEEN_HEARTS) {
    errors.push(`Seed ${seed} violated heart spacing (${minHeartGap})`);
  }

  if (consecutiveSameId > 0 || consecutiveHigh > 0 || boundaryGapViolations > 0) {
    errors.push(`Seed ${seed} failed sequence invariants`);
  }
}

// 6. Validate speed-responsive generated geometry & route solver across all 5 speed checkpoints
const speedCheckpointStats = {};
for (const speed of [340, 360, 390, 420, 440]) {
  let passCount = 0;
  let scaledPatternCount = 0;
  for (const basePat of OBSTACLE_PATTERNS) {
    const resolved = resolvePatternGeometryForSpeed(basePat, speed);
    if (resolved !== basePat) scaledPatternCount += 1;

    // Ground items & platforms must remain cleanly bounded with zero overlaps
    const groundSpans = [];
    for (let hi = 0; hi < resolved.hazards.length; hi++) {
      const h = resolved.hazards[hi];
      const hw = h.width ?? HAZARD_FORMATIONS[h.formation ?? 'SINGLE'];
      if (h.platformIndex !== undefined) {
        const host = resolved.platforms[h.platformIndex];
        if (!host || h.offsetX < 0 || h.offsetX + hw > host.width) {
          errors.push(`[${resolved.id}@${speed}] Platform hazard ${hi} outside host width`);
        }
      } else {
        if (h.offsetX < 0 || h.offsetX + hw > resolved.width) {
          errors.push(`[${resolved.id}@${speed}] Ground hazard ${hi} outside pattern width`);
        }
        groundSpans.push({ start: h.offsetX, end: h.offsetX + hw });
      }
    }
    for (const g of resolved.gaps ?? []) {
      if (g.offsetX < 0 || g.offsetX + g.width > resolved.width) {
        errors.push(`[${resolved.id}@${speed}] Ground gap outside pattern width`);
      }
      groundSpans.push({ start: g.offsetX, end: g.offsetX + g.width });
    }
    groundSpans.sort((a, b) => a.start - b.start);
    for (let k = 1; k < groundSpans.length; k++) {
      if (groundSpans[k].start < groundSpans[k - 1].end) {
        errors.push(`[${resolved.id}@${speed}] Overlapping ground hazards/gaps`);
      }
    }

    const routeAtSpeed = evaluatePatternRoutes(resolved, constants, {
      scrollSpeed: speed,
      hazardMarginPx: 5,
      extraCooldownMs: 45,
      minDwellSteps: 3,
      edgeMarginPx: 6,
    });
    if (!routeAtSpeed.passable) {
      errors.push(`[${resolved.id}@${speed}] Scaled route failed solver (BLUE:${routeAtSpeed.fromBlue.failedAtX}, ORANGE:${routeAtSpeed.fromOrange.failedAtX})`);
    } else {
      passCount += 1;
    }
  }
  speedCheckpointStats[speed] = { passCount, scaledPatternCount };
}

console.log(JSON.stringify({ stats, speedCheckpointStats, simResults, errors }, null, 2));

if (errors.length > 0) {
  process.exit(1);
}
