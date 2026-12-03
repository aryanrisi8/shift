import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { evaluatePatternRoutes } from './patternRouteSolver.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

class MemoryStorage {
  constructor(initial = {}) {
    this.map = new Map(Object.entries(initial));
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
}

class MockBody {
  constructor() {
    this.checkCollision = { none: false, up: true, down: true, left: true, right: true };
    this.enable = true;
    this.moves = true;
  }
  setSize(w, h) {
    this.width = w;
    this.height = h;
    return this;
  }
  setOffset(x, y) {
    this.offsetX = x;
    this.offsetY = y;
    return this;
  }
  setAllowGravity() { return this; }
  setImmovable() { return this; }
  setFriction() { return this; }
  setVelocity() { return this; }
  updateFromGameObject() {}
}

class MockSpriteBase {
  constructor(scene, x, y, widthOrKey, height, textureKey) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    if (typeof widthOrKey === 'number') {
      this.width = widthOrKey;
      this.height = height;
      this.textureKey = textureKey;
    } else {
      this.width = 30;
      this.height = 30;
      this.textureKey = widthOrKey;
    }
    this.body = null;
    this.alpha = 1;
    this.depth = 0;
    this.visible = true;
    this.tilePositionX = 0;
    this.destroyed = false;
  }
  setOrigin() { return this; }
  setTexture(k) { this.textureKey = k; return this; }
  setAlpha(a) { this.alpha = a; return this; }
  setDepth(d) { this.depth = d; return this; }
  setVisible(v) { this.visible = v; return this; }
  setSize(w, h) { this.width = w; this.height = h; return this; }
  setDisplaySize() { return this; }
  setStrokeStyle() { return this; }
  setFillStyle() { return this; }
  setPosition(x, y) { this.x = x; this.y = y; return this; }
  setText(t) { this.text = t; return this; }
  setColor(c) { this.color = c; return this; }
  destroy() {
    if (!this.scene) return;
    this.destroyed = true;
    this.scene = undefined;
    this.body = undefined;
  }
}

class MockContainer extends MockSpriteBase {
  constructor(scene, x = 0, y = 0) {
    super(scene, x, y, 'CONTAINER');
    this.items = [];
  }
  add(items) {
    const list = Array.isArray(items) ? items : [items];
    this.items.push(...list);
    return this;
  }
  destroy() {
    for (const item of this.items) {
      if (item && typeof item.destroy === 'function') item.destroy();
    }
    this.items = [];
    super.destroy();
  }
}

class MockGroup {
  constructor(scene) {
    this.scene = scene;
    this.children = new Set();
  }
  add(child) {
    this.children.add(child);
    return this;
  }
  remove(child, _removeFromScene, destroyChild) {
    if (!this.children.has(child)) return this;
    this.children.delete(child);
    if (destroyChild) child.destroy();
    return this;
  }
  destroy(destroyChildren = false) {
    if (!this.scene) return;
    if (destroyChildren) {
      for (const child of [...this.children]) {
        child.destroy();
      }
    }
    this.children.clear();
    this.scene = undefined;
    this.children = undefined;
  }
}

const phaserMock = {
  GameObjects: {
    TileSprite: MockSpriteBase,
  },
  Physics: {
    Arcade: {
      Sprite: MockSpriteBase,
    },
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
    throw new Error(`Unsupported external require: ${req}`);
  };

  const fn = new Function('exports', 'require', 'module', cjsCode);
  fn(mod.exports, localRequire, mod);
  return mod.exports;
}

function createMockScene() {
  const scene = {
    add: {
      existing: () => {},
      container: (x = 0, y = 0) => new MockContainer(scene, x, y),
      rectangle: (x, y, w, h) => new MockSpriteBase(scene, x, y, w, h, 'RECT'),
      image: (x, y, key) => new MockSpriteBase(scene, x, y, key),
      text: (x, y, value) => {
        const obj = new MockSpriteBase(scene, x, y, 'TEXT');
        obj.text = value;
        return obj;
      },
    },
    physics: {
      add: {
        existing: (obj) => {
          obj.body = new MockBody();
        },
      },
    },
  };
  return scene;
}

const cache = {};
const constants = loadTsModule('src/config/constants.ts', cache);
const {
  BUFF_CONFIG,
  GAME_CONFIG,
  HEART_CONFIG,
  PHYSICS_CONFIG,
  PLAYER_CONFIG,
  STORAGE_KEYS,
  TEXTURE_KEYS,
  WORLD_CONFIG,
} = constants;
const { OBSTACLE_PATTERNS } = loadTsModule('src/config/patterns.ts', cache);
const { BuffManager } = loadTsModule('src/systems/BuffManager.ts', cache);
const { HeartInventory } = loadTsModule('src/systems/HeartInventory.ts', cache);
const { ScoreManager } = loadTsModule('src/systems/ScoreManager.ts', cache);
const { Collectible } = loadTsModule('src/entities/Collectible.ts', cache);
const { ObstacleSpawner } = loadTsModule('src/systems/ObstacleSpawner.ts', cache);
const { PatternGenerator } = loadTsModule('src/systems/PatternGenerator.ts', cache);
const { BuffHud } = loadTsModule('src/ui/BuffHud.ts', cache);

// 1. BuffManager: Single Active Slot Replacement, Wings, Timed Clearing, Mystery 60/35/5 (Excludes Wings/Heart)
{
  assert.equal(BuffManager.resolveMysteryReward(0), 'SHIELD');
  assert.equal(BuffManager.resolveMysteryReward(0.599999), 'SHIELD');
  assert.equal(BuffManager.resolveMysteryReward(0.6), 'MULTIPLIER_2X');
  assert.equal(BuffManager.resolveMysteryReward(0.949999), 'MULTIPLIER_2X');
  assert.equal(BuffManager.resolveMysteryReward(0.95), 'INVINCIBILITY');
  assert.equal(BuffManager.resolveMysteryReward(0.999999), 'INVINCIBILITY');

  // Verify 100,000 mystery draws match 60 / 35 / 5 and NEVER yield WINGS or HEART
  let rngState = 20261203;
  const detRng = () => {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const mysteryBuff = new BuffManager(detRng);
  const counts = { SHIELD: 0, MULTIPLIER_2X: 0, INVINCIBILITY: 0 };
  for (let i = 0; i < 100_000; i++) {
    const res = mysteryBuff.applyCollectible('MYSTERY');
    assert.ok(res.resolvedType in counts, `Unexpected Mystery reward: ${res.resolvedType}`);
    counts[res.resolvedType]++;
    mysteryBuff.reset();
  }
  const shieldPct = counts.SHIELD / 1000;
  const multPct = counts.MULTIPLIER_2X / 1000;
  const invPct = counts.INVINCIBILITY / 1000;
  assert.ok(Math.abs(shieldPct - 60) < 0.6, `Shield pct ${shieldPct}`);
  assert.ok(Math.abs(multPct - 35) < 0.6, `2X pct ${multPct}`);
  assert.ok(Math.abs(invPct - 5) < 0.3, `Invincibility pct ${invPct}`);

  // Shield: 1-hit only, no stack, duplicate refresh
  {
    const bm = new BuffManager(() => 0.1);
    const first = bm.applyCollectible('SHIELD');
    assert.equal(first.previousBuff, null);
    assert.equal(first.replacedBuff, null);
    assert.equal(first.wasRefreshed, false);
    assert.equal(bm.getActiveBuff(), 'SHIELD');
    assert.equal(bm.hasShield(), true);
    assert.equal(bm.isInvincible(), false);

    const dup = bm.applyCollectible('SHIELD');
    assert.equal(dup.wasRefreshed, true);
    assert.equal(dup.replacedBuff, null);

    assert.equal(bm.onHazardCollision(), 'SHIELD_ABSORBED');
    assert.equal(bm.getActiveBuff(), null);
    assert.equal(bm.hasShield(), false);
    assert.equal(bm.isInvincible(), false);
    assert.equal(bm.onHazardCollision(), 'LETHAL');
  }

  // Wings: 1 ground-gap rescue only, does NOT block hazards, consumed once
  {
    const bm = new BuffManager();
    const res = bm.applyCollectible('WINGS');
    assert.equal(res.resolvedType, 'WINGS');
    assert.equal(bm.getActiveBuff(), 'WINGS');
    assert.equal(bm.hasWings(), true);
    assert.equal(bm.onHazardCollision(), 'LETHAL', 'Wings must not block spikes or shared hazards');
    assert.equal(bm.consumeWingsForRescue(), true);
    assert.equal(bm.hasWings(), false);
    assert.equal(bm.getActiveBuff(), null);
    assert.equal(bm.consumeWingsForRescue(), false);
  }

  // All 12 active-slot replacement transitions (A -> B): immediately clear previous buff, timer, charge
  const slotBuffs = ['SHIELD', 'INVINCIBILITY', 'MULTIPLIER_2X', 'WINGS'];
  for (const firstBuff of slotBuffs) {
    for (const secondBuff of slotBuffs) {
      if (firstBuff === secondBuff) continue;
      const bm = new BuffManager();
      bm.applyCollectible(firstBuff);
      bm.update(1000);
      const outcome = bm.applyCollectible(secondBuff);
      assert.equal(outcome.previousBuff, firstBuff);
      assert.equal(outcome.replacedBuff, firstBuff);
      assert.equal(outcome.resolvedType, secondBuff);
      assert.equal(outcome.wasRefreshed, false);
      assert.equal(bm.getActiveBuff(), secondBuff);
      assert.equal(bm.hasShield(), secondBuff === 'SHIELD');
      assert.equal(bm.hasWings(), secondBuff === 'WINGS');
      assert.equal(bm.isInvincible(), secondBuff === 'INVINCIBILITY');
      assert.equal(
        bm.getInvincibilityRemainingMs(),
        secondBuff === 'INVINCIBILITY' ? BUFF_CONFIG.INVINCIBILITY_DURATION_MS : 0
      );
      assert.equal(
        bm.getMultiplier2xRemainingMs(),
        secondBuff === 'MULTIPLIER_2X' ? BUFF_CONFIG.MULTIPLIER_2X_DURATION_MS : 0
      );
      assert.equal(bm.getScoreMultiplier(), secondBuff === 'MULTIPLIER_2X' ? 2 : 1);
    }
  }

  // Timed decay & same-buff duration refresh (6s Invincibility, 12s 2X) + ScoreManager scaling
  {
    const bm = new BuffManager();
    bm.applyCollectible('INVINCIBILITY');
    assert.equal(bm.onHazardCollision(), 'IMMUNE');
    bm.update(4500);
    assert.equal(bm.getInvincibilityRemainingMs(), 1500);
    const refreshInv = bm.applyCollectible('INVINCIBILITY');
    assert.equal(refreshInv.wasRefreshed, true);
    assert.equal(refreshInv.replacedBuff, null);
    assert.equal(bm.getInvincibilityRemainingMs(), 6000);
    bm.update(6000);
    assert.equal(bm.isInvincible(), false);
    assert.equal(bm.getActiveBuff(), null);

    const score = new ScoreManager(new MemoryStorage());
    bm.applyCollectible('MULTIPLIER_2X');
    assert.equal(bm.getMultiplier2xRemainingMs(), 12000);
    assert.equal(bm.getScoreMultiplier(), 2);
    score.addDistancePixels(340 * 1 * bm.getScoreMultiplier());
    assert.equal(score.getDistanceMetres(), 6); // floor(680 / 100) = 6

    bm.update(5000);
    assert.equal(bm.getMultiplier2xRemainingMs(), 7000);
    const refresh2x = bm.applyCollectible('MULTIPLIER_2X');
    assert.equal(refresh2x.wasRefreshed, true);
    assert.equal(bm.getMultiplier2xRemainingMs(), 12000);
    bm.update(12000);
    assert.equal(bm.getActiveBuff(), null);
    assert.equal(bm.getScoreMultiplier(), 1);
  }

  // Mystery resolves reward cleanly & replaces previous buff (including Wings)
  {
    const bm = new BuffManager(() => 0.72); // -> MULTIPLIER_2X
    bm.applyCollectible('WINGS');
    const mysteryOutcome = bm.applyCollectible('MYSTERY');
    assert.equal(mysteryOutcome.wasMystery, true);
    assert.equal(mysteryOutcome.resolvedType, 'MULTIPLIER_2X');
    assert.equal(mysteryOutcome.previousBuff, 'WINGS');
    assert.equal(mysteryOutcome.replacedBuff, 'WINGS');
    assert.equal(bm.hasWings(), false);
    assert.equal(bm.getActiveBuff(), 'MULTIPLIER_2X');
    assert.equal(bm.getMultiplier2xRemainingMs(), 12000);
  }

  // Revival keeps active 2X, clears Shield/Wings, grants 3s separate revive protection
  {
    const bm = new BuffManager();
    bm.applyCollectible('MULTIPLIER_2X');
    bm.update(2000); // 10000ms 2X left
    bm.prepareForRevive();
    assert.equal(bm.getActiveBuff(), 'MULTIPLIER_2X');
    assert.equal(bm.getMultiplier2xRemainingMs(), 10000);
    assert.equal(bm.getReviveProtectionRemainingMs(), 3000);
    assert.equal(bm.isHazardImmune(), true);
    assert.equal(bm.onHazardCollision(), 'IMMUNE');
    bm.update(3000);
    assert.equal(bm.getReviveProtectionRemainingMs(), 0);
    assert.equal(bm.isHazardImmune(), false);
    assert.equal(bm.getActiveBuff(), 'MULTIPLIER_2X');

    bm.applyCollectible('WINGS');
    bm.prepareForRevive();
    assert.equal(bm.getActiveBuff(), null);
    assert.equal(bm.hasWings(), false);
    assert.equal(bm.getReviveProtectionRemainingMs(), 3000);
  }
}

// 2. HeartInventory persistence & boundary rules
{
  const sharedStorage = new MemoryStorage();
  const h1 = new HeartInventory(sharedStorage);
  assert.equal(h1.getCount(), HEART_CONFIG.INITIAL_HEARTS);
  assert.equal(h1.canRevive(), false);

  assert.equal(h1.addHeart(), true);
  assert.equal(h1.addHeart(), true);
  assert.equal(h1.addHeart(), true);
  assert.equal(h1.addHeart(), false); // Capped at 3
  assert.equal(h1.getCount(), 3);
  assert.equal(sharedStorage.getItem(STORAGE_KEYS.HEARTS), '3');

  // Browser refresh / reopen simulation
  const hReloaded = new HeartInventory(sharedStorage);
  assert.equal(hReloaded.getCount(), 3);
  assert.equal(hReloaded.consumeHeart(), true);
  assert.equal(hReloaded.getCount(), 2);

  // ScoreManager reset / new run must NOT alter persistent hearts
  const newRunScore = new ScoreManager(sharedStorage);
  assert.equal(newRunScore.getDistanceMetres(), 0);
  assert.equal(new HeartInventory(sharedStorage).getCount(), 2);

  // Corrupt / out-of-range / throwing / null storage fallback
  for (const bad of ['abc', '-5', 'NaN', 'Infinity']) {
    assert.equal(new HeartInventory(new MemoryStorage({ [STORAGE_KEYS.HEARTS]: bad })).getCount(), 0);
  }
  assert.equal(new HeartInventory(new MemoryStorage({ [STORAGE_KEYS.HEARTS]: '99' })).getCount(), 3);
  assert.equal(new HeartInventory(null).getCount(), 0);

  const throwingStorage = {
    getItem() { throw new Error('Blocked'); },
    setItem() { throw new Error('Blocked'); },
  };
  const safeHearts = new HeartInventory(throwingStorage);
  assert.equal(safeHearts.getCount(), 0);
  assert.equal(safeHearts.addHeart(), true);
  assert.equal(safeHearts.consumeHeart(), true);
}

// 3. Collectible single-pickup guard & texture keys (including WINGS)
{
  const scene = createMockScene();
  const types = [
    ['HEART', TEXTURE_KEYS.COLLECTIBLE_HEART],
    ['SHIELD', TEXTURE_KEYS.COLLECTIBLE_SHIELD],
    ['INVINCIBILITY', TEXTURE_KEYS.COLLECTIBLE_INVINCIBILITY],
    ['MULTIPLIER_2X', TEXTURE_KEYS.COLLECTIBLE_2X],
    ['WINGS', TEXTURE_KEYS.COLLECTIBLE_WINGS],
    ['MYSTERY', TEXTURE_KEYS.COLLECTIBLE_MYSTERY],
  ];
  for (const [type, tex] of types) {
    const c = new Collectible(scene, 500, 300, type);
    assert.equal(c.textureKey, tex);
    assert.equal(c.tryCollect(), true);
    assert.equal(c.tryCollect(), false, 'Collectible must not trigger twice');
    assert.equal(c.body.enable, false);
    assert.equal(c.body.checkCollision.none, true);
  }
}

// 3B. Dedicated BuffHud sync: empty state, Shield, Wings, smooth timed timer bar, pending SAFE EXIT, replacement
{
  const scene = createMockScene();
  const hud = new BuffHud(scene);
  const bm = new BuffManager();

  hud.sync(bm);
  bm.applyCollectible('SHIELD');
  hud.sync(bm);
  assert.equal(bm.getActiveTimedProgress(), null);

  bm.applyCollectible('INVINCIBILITY');
  hud.sync(bm);
  assert.deepEqual(bm.getActiveTimedProgress(), {
    remainingMs: 6000,
    totalMs: 6000,
    pendingExpiration: false,
  });
  bm.update(3000, true);
  hud.sync(bm);
  assert.deepEqual(bm.getActiveTimedProgress(), {
    remainingMs: 3000,
    totalMs: 6000,
    pendingExpiration: false,
  });

  // Entering pending expiration keeps HUD active and displays SAFE EXIT (never 0.0s)
  bm.update(3500, false);
  assert.equal(bm.isInvincibilityPendingExpiration(), true);
  hud.sync(bm);
  assert.equal(hud.valueText.text, 'SAFE EXIT');
  assert.notEqual(hud.valueText.text, '0.0s');
  assert.deepEqual(bm.getActiveTimedProgress(), {
    remainingMs: 0,
    totalMs: 6000,
    pendingExpiration: true,
  });

  // Reaching safe exit clears active slot and HUD immediately
  bm.update(16, true);
  hud.sync(bm);
  assert.equal(bm.getActiveBuff(), null);
  assert.equal(bm.getActiveTimedProgress(), null);
  assert.equal(hud.titleText.text, 'NO ACTIVE BUFF');

  // Replacing with WINGS hides timed progress and activates Wings immediately
  bm.applyCollectible('INVINCIBILITY');
  bm.applyCollectible('WINGS');
  hud.sync(bm);
  assert.equal(bm.getActiveTimedProgress(), null);
  assert.equal(bm.hasWings(), true);

  hud.destroy();
}

// 4. Ground gaps (zero collision segments inside gaps), safe gap revival bridge, & cleanup
{
  const scene = createMockScene();
  const groundGroup = new MockGroup(scene);
  const platformGroup = new MockGroup(scene);
  const hazardGroup = new MockGroup(scene);
  const collectibleGroup = new MockGroup(scene);

  const gapPattern = {
    id: 'test-gap-collectible',
    name: 'Test Gap Pattern',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 360,
    platforms: [{ offsetX: 80, topOffsetFromGround: 96, width: 120, dimension: 'BLUE' }],
    hazards: [],
    gaps: [{ offsetX: 60, width: 160 }],
    collectibles: [{ offsetX: 60, heightAboveSurface: 28, type: 'SHIELD', platformIndex: 0 }],
  };

  const singleGen = new PatternGenerator({ patterns: [gapPattern], seed: 7 });
  const spawner = new ObstacleSpawner(
    scene,
    singleGen,
    platformGroup,
    hazardGroup,
    'BLUE',
    PLAYER_CONFIG.HORIZONTAL_SPEED,
    groundGroup,
    collectibleGroup
  );
  spawner.initialize();

  // First pattern spawned at originX = INITIAL_SPAWN_X (1060), gap spans [1120, 1280]
  const gapStart = 1060 + 60;
  const gapEnd = gapStart + 160;
  const segments = [...groundGroup.children];
  const anySegmentInsideGap = segments.some((seg) => seg.x < gapEnd - 1 && seg.x + seg.width > gapStart + 1);
  assert.equal(anySegmentInsideGap, false, 'No ground segment may cover inside the gap');

  // Scroll forward until center of first gap aligns with PLAYER_CONFIG.START_X (220)
  const gapCenter = (gapStart + gapEnd) / 2; // 1200
  const scrollDist = gapCenter - PLAYER_CONFIG.START_X; // 980px
  const stepSec = 0.02;
  const steps = Math.round(scrollDist / (PLAYER_CONFIG.HORIZONTAL_SPEED * stepSec));
  for (let i = 0; i < steps; i++) {
    spawner.update(stepSec);
  }

  // Verify gap sits directly under START_X before revival
  assert.equal(
    spawner.hasAnyGroundSegmentOverlap(PLAYER_CONFIG.START_X - 16, PLAYER_CONFIG.START_X + 16),
    false,
    'Open gap must have zero ground segment overlap under player'
  );
  const hasGroundBeforeRevive = [...groundGroup.children].some(
    (seg) => seg.x <= PLAYER_CONFIG.START_X - 16 && seg.x + seg.width >= PLAYER_CONFIG.START_X + 16
  );
  assert.equal(hasGroundBeforeRevive, false, 'Gap should sit beneath player X at death moment');

  const safeY = spawner.ensureSafeSurfaceForRevival(
    PLAYER_CONFIG.START_X,
    PLAYER_CONFIG.WIDTH / 2,
    PLAYER_CONFIG.HEIGHT / 2
  );
  assert.equal(safeY, WORLD_CONFIG.GROUND_Y - PLAYER_CONFIG.HEIGHT / 2);
  assert.equal(
    spawner.hasSafeGroundFootprint(PLAYER_CONFIG.START_X, PLAYER_CONFIG.WIDTH / 2),
    true,
    'Solid bridge/ground under player makes ground footprint safe'
  );

  const bridge = [...groundGroup.children].find((seg) => seg.isOneWayBridge());
  assert.ok(bridge, 'Revival bridge must spawn over missing gap');
  assert.equal(bridge.body.checkCollision.up, true);
  assert.equal(bridge.body.checkCollision.left, false);
  assert.equal(bridge.body.checkCollision.right, false);

  // Destroy Groups BEFORE spawner.destroy() (Day 4 shutdown order regression check)
  groundGroup.destroy(true);
  platformGroup.destroy(true);
  hazardGroup.destroy(true);
  collectibleGroup.destroy(true);
  spawner.destroy();
  spawner.destroy();
}

// 5. Dev testing controls & production-exclusion invariants (Single Active Slot)
{
  const bm = new BuffManager();
  const shieldForced = bm.applyForcedMystery('SHIELD');
  assert.equal(shieldForced.wasMystery, true);
  assert.equal(shieldForced.resolvedType, 'SHIELD');
  assert.equal(bm.hasShield(), true);

  // Forcing Invincibility replaces Shield immediately
  const invForced = bm.applyForcedMystery('INVINCIBILITY');
  assert.equal(invForced.replacedBuff, 'SHIELD');
  assert.equal(bm.hasShield(), false);
  assert.equal(bm.getActiveBuff(), 'INVINCIBILITY');
  bm.update(4000);
  assert.equal(bm.getInvincibilityRemainingMs(), 2000);
  const refInv = bm.refreshTimedBuffs();
  assert.deepEqual(refInv, { refreshedInvincibility: true, refreshedMultiplier2x: false });
  assert.equal(bm.getInvincibilityRemainingMs(), 6000);

  // Forcing 2X replaces Invincibility immediately and refreshes only 2X
  const multForced = bm.applyForcedMystery('MULTIPLIER_2X');
  assert.equal(multForced.replacedBuff, 'INVINCIBILITY');
  assert.equal(bm.isInvincible(), false);
  assert.equal(bm.getActiveBuff(), 'MULTIPLIER_2X');
  bm.update(5000);
  assert.equal(bm.getMultiplier2xRemainingMs(), 7000);
  const ref2x = bm.refreshTimedBuffs();
  assert.deepEqual(ref2x, { refreshedInvincibility: false, refreshedMultiplier2x: true });
  assert.equal(bm.getMultiplier2xRemainingMs(), 12000);

  bm.expireTimedBuffs();
  assert.equal(bm.getActiveBuff(), null);
  assert.equal(bm.getMultiplier2xRemainingMs(), 0);

  // Expiring timed buffs leaves Shield or Wings intact
  bm.forceActivateBuff('WINGS');
  assert.equal(bm.hasWings(), true);
  bm.expireTimedBuffs();
  assert.equal(bm.hasWings(), true, 'Expiring timed buffs keeps active Wings');

  // Heart setCount and non-best-mutating ScoreManager setDistanceMetres
  const mem = new MemoryStorage({ [STORAGE_KEYS.BEST_DISTANCE]: '250' });
  const h = new HeartInventory(mem);
  assert.equal(h.setCount(2), 2);
  assert.equal(mem.getItem(STORAGE_KEYS.HEARTS), '2');
  assert.equal(h.setCount(99), 3);

  const score = new ScoreManager(mem);
  score.setDistanceMetres(400);
  assert.equal(score.getDistanceMetres(), 400);
  assert.equal(mem.getItem(STORAGE_KEYS.BEST_DISTANCE), '250', 'Setting test distance must not overwrite stored best');

  // Test obstacle/collectible/gap spawning cleanup via ObstacleSpawner
  const scene = createMockScene();
  const gGroup = new MockGroup(scene);
  const pGroup = new MockGroup(scene);
  const hGroup = new MockGroup(scene);
  const cGroup = new MockGroup(scene);
  const spawner = new ObstacleSpawner(
    scene,
    new PatternGenerator({ seed: 99 }),
    pGroup,
    hGroup,
    'BLUE',
    PLAYER_CONFIG.HORIZONTAL_SPEED,
    gGroup,
    cGroup
  );
  spawner.initialize();
  const spawnedHeart = spawner.spawnTestCollectible('HEART', 350, WORLD_CONFIG.GROUND_Y - 28);
  assert.ok(spawnedHeart && cGroup.children.has(spawnedHeart));
  const spawnedWings = spawner.spawnTestCollectible('WINGS', 410, WORLD_CONFIG.GROUND_Y - 28);
  assert.ok(spawnedWings && cGroup.children.has(spawnedWings));
  assert.equal(spawnedWings.textureKey, TEXTURE_KEYS.COLLECTIBLE_WINGS);
  const spawnedShared = spawner.spawnTestHazard('SHARED', 450);
  assert.ok(hGroup.children.has(spawnedShared));
  assert.equal(spawnedShared.isDimensionActive(), true);

  spawner.carveTestGap(150, 160);
  const coversCarvedGap = [...gGroup.children].some((seg) => seg.x < 309 && seg.x + seg.width > 151);
  assert.equal(coversCarvedGap, false, 'carveTestGap removes solid floor cleanly');

  const safeY = spawner.ensureSafeSurfaceForRevival(220, 16, 16);
  assert.equal(safeY, WORLD_CONFIG.GROUND_Y - 16);
  assert.ok([...gGroup.children].some((seg) => seg.isOneWayBridge()));

  spawner.destroy();
  assert.equal(gGroup.children.size, 0);
  assert.equal(cGroup.children.size, 0);
}

// 6. Pattern sequence fairness regression checks (broken old vs fixed new + combined suites + reward/wings)
{
  // Reject an impossible pre-fix pattern configuration (short LOW platform right over LONG_STRIP pit)
  const preFixBrokenCombo = {
    id: 'broken-short-island',
    name: 'Broken Short Island',
    category: 'COMBINATION',
    intensity: 'HIGH',
    width: 500,
    platforms: [
      { offsetX: 20, topOffsetFromGround: 60, width: 96, dimension: 'BLUE' },
      { offsetX: 225, topOffsetFromGround: 136, width: 96, dimension: 'ORANGE' },
    ],
    hazards: [{ offsetX: 110, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'LONG_STRIP' }],
  };
  const brokenEval = evaluatePatternRoutes(preFixBrokenCombo, constants, {
    startX: -75,
    exitMarginX: 165,
    requireGroundedBeforeX: preFixBrokenCombo.width + 165,
  });
  assert.equal(brokenEval.passable, false, 'Solver must catch previously impossible short-island combo');

  // Verify ALL 10 fixed patterns + representative gap+hazard / platform+hazard / reward & wings combos pass cleanly
  const criticalIds = [
    'combo-short-island-switch-bo',
    'combo-short-island-switch-ob',
    'combo-three-tier-bob-over-shared',
    'combo-three-tier-obo-over-shared',
    'combo-apex-climb-over-shared-floor',
    'combo-drop-off-deck-into-switch-bo',
    'combo-drop-off-deck-into-switch-ob',
    'combo-apex-cross-guard-finale',
    'combo-consecutive-spiked-cross-dim-decks-bo',
    'combo-consecutive-spiked-cross-dim-decks-ob',
    'combo-alternating-jump-switch-4beat-bo',
    'combo-sky-cascade-alternating-bo',
    'gap-then-shared-spike',
    'shared-spike-then-gap',
    'gap-then-blue-barrier',
    'blue-barrier-then-gap',
    'gap-dim-relay-bo-390',
    'reward-shield-blue-deck-over-orange-barrier',
    'reward-2x-blue-over-orange-barrier',
    'reward-2x-orange-over-blue-barrier',
    'reward-wings-blue-deck-over-orange-barrier',
    'reward-wings-orange-perch-over-shared',
    'reward-mystery-combo-bridge',
    'reward-invincible-sky-perch-bo',
    'reward-heart-apex-climb-bo',
  ];

  const byId = new Map(OBSTACLE_PATTERNS.map((p) => [p.id, p]));
  for (const id of criticalIds) {
    const pat = byId.get(id);
    assert.ok(pat, `Missing regression pattern ${id}`);
    const fair = evaluatePatternRoutes(pat, constants, {
      startX: -75,
      exitMarginX: 165,
      requireGroundedBeforeX: pat.width + 165,
      hazardMarginPx: 5,
      extraCooldownMs: 45,
      minDwellSteps: 3,
      edgeMarginPx: 6,
    });
    assert.equal(fair.passable, true, `Regression pattern ${id} failed fairness route evaluation`);
  }
}

// 7. Invincibility safe expiration, continuous baseline ground checks, & restored Testing Mode controls
{
  // 7A. BuffManager safe expiration does NOT refresh to 6s and holds immune until safe
  const bm = new BuffManager();
  bm.applyCollectible('INVINCIBILITY');
  bm.update(5600, false);
  assert.equal(bm.getInvincibilityRemainingMs(), 400);
  assert.equal(bm.isInvincibilityPendingExpiration(), false);

  bm.update(500, false); // reaches 0 during unsafe situation
  assert.equal(bm.getInvincibilityRemainingMs(), 0, 'Must never reset back to 6s');
  assert.equal(bm.isInvincibilityPendingExpiration(), true);
  assert.equal(bm.isInvincible(), true);
  assert.equal(bm.isGapProtectionActive(), true);
  assert.equal(bm.getActiveBuff(), 'INVINCIBILITY');
  assert.equal(bm.onHazardCollision(), 'IMMUNE');

  bm.update(500, false);
  assert.equal(bm.isInvincible(), true, 'Must stay active across subsequent unsafe ticks');

  // Once safe, expires immediately on next update without refreshing
  bm.update(16, true);
  assert.equal(bm.getActiveBuff(), null);
  assert.equal(bm.isInvincible(), false);
  assert.equal(bm.isGapProtectionActive(), false);
  assert.equal(bm.isInvincibilityPendingExpiration(), false);
  assert.equal(bm.onHazardCollision(), 'LETHAL');

  // Wings replacing pending Invincibility clears pending state cleanly (single slot invariant)
  bm.applyCollectible('INVINCIBILITY');
  bm.fastForwardActiveTimedToMs(0);
  assert.equal(bm.isInvincibilityPendingExpiration(), true);
  const replaced = bm.applyCollectible('WINGS');
  assert.equal(replaced.replacedBuff, 'INVINCIBILITY');
  assert.equal(bm.isInvincibilityPendingExpiration(), false);
  assert.equal(bm.isInvincible(), false);
  assert.equal(bm.hasWings(), true);
  assert.equal(bm.isGapProtectionActive(), true);

  // Invincibility replacing Wings clears Wings
  const backToInv = bm.applyCollectible('INVINCIBILITY');
  assert.equal(backToInv.replacedBuff, 'WINGS');
  assert.equal(bm.hasWings(), false);
  assert.equal(bm.isInvincible(), true);
  assert.equal(bm.isGapProtectionActive(), true);

  // 7B. ObstacleSpawner ground geometry + speed-scaled 1.5s safe expiration checks
  const scene = createMockScene();
  const gGroup = new MockGroup(scene);
  const pGroup = new MockGroup(scene);
  const hGroup = new MockGroup(scene);
  const cGroup = new MockGroup(scene);

  const flatClearPatternA = {
    id: 'test-flat-clear-a',
    name: 'Flat Clear A',
    category: 'JUMP',
    intensity: 'LOW',
    width: 700,
    platforms: [],
    hazards: [],
  };
  const flatClearPatternB = {
    ...flatClearPatternA,
    id: 'test-flat-clear-b',
    name: 'Flat Clear B',
  };
  const spawner = new ObstacleSpawner(
    scene,
    new PatternGenerator({ patterns: [flatClearPatternA, flatClearPatternB], seed: 11 }),
    pGroup,
    hGroup,
    'BLUE',
    PLAYER_CONFIG.HORIZONTAL_SPEED,
    gGroup,
    cGroup
  );
  spawner.initialize();

  // Solid ground & safe clearance -> allowed only when grounded on ground baseline and not falling/airborne
  assert.equal(
    spawner.isSafeForInvincibilityExpiration(PLAYER_CONFIG.START_X, 16, 340, true, false),
    true
  );
  assert.equal(
    spawner.isSafeForInvincibilityExpiration(PLAYER_CONFIG.START_X, 16, 340, false, false),
    false,
    'Must not expire while not grounded on solid ground'
  );
  assert.equal(
    spawner.isSafeForInvincibilityExpiration(PLAYER_CONFIG.START_X, 16, 340, true, true),
    false,
    'Must not expire while falling or airborne'
  );

  // Speed-scaled lookahead (1.5s): a gap 570px ahead is safe at 340 px/s (510px lookahead)
  // but UNSAFE at 450 px/s (675px lookahead)
  const distGapX = PLAYER_CONFIG.START_X + 16 + 570;
  spawner.carveTestGap(distGapX, 120);
  assert.equal(
    spawner.isSafeForInvincibilityExpiration(PLAYER_CONFIG.START_X, 16, 340, true, false),
    true
  );
  assert.equal(
    spawner.isSafeForInvincibilityExpiration(PLAYER_CONFIG.START_X, 16, 450, true, false),
    false,
    'Lookahead must scale dynamically with scrollSpeed'
  );

  // Lethal spike inside 1.5s window blocks expiration without carving/adding any arbitrary bridges
  const nearSpikeX = PLAYER_CONFIG.START_X + 260;
  spawner.spawnTestHazard('SHARED', nearSpikeX);
  assert.equal(
    spawner.isSafeForInvincibilityExpiration(PLAYER_CONFIG.START_X, 16, 340, true, false),
    false,
    'Lethal hazard within 1.5s window must block expiration'
  );
  assert.equal(
    spawner.hasSolidGroundSpan(nearSpikeX - 40, nearSpikeX + 40),
    true,
    'Ground under spiked area remains solid continuous ground'
  );

  spawner.destroy();

  // 7C. Active obstacle sequence tracking blocks expiration while inside multi-hazard pattern
  const seqScene = createMockScene();
  const seqGround = new MockGroup(seqScene);
  const seqPlat = new MockGroup(seqScene);
  const seqHaz = new MockGroup(seqScene);
  const seqPatternA = {
    id: 'test-sequence-a',
    name: 'Test Sequence A',
    category: 'SWITCH',
    intensity: 'MEDIUM',
    width: 600,
    platforms: [],
    hazards: [
      { offsetX: 40, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SINGLE' },
      { offsetX: 380, bottomOffsetFromGround: 0, dimension: 'ORANGE', formation: 'SINGLE' },
    ],
  };
  const seqPatternB = {
    ...seqPatternA,
    id: 'test-sequence-b',
    name: 'Test Sequence B',
  };
  const seqSpawner = new ObstacleSpawner(
    seqScene,
    new PatternGenerator({ patterns: [seqPatternA, seqPatternB], seed: 13 }),
    seqPlat,
    seqHaz,
    'BLUE',
    PLAYER_CONFIG.HORIZONTAL_SPEED,
    seqGround
  );
  seqSpawner.initialize();
  const targetMidX = 1060 + 220;
  const scrollDist = targetMidX - PLAYER_CONFIG.START_X;
  const stepSec = 0.02;
  const steps = Math.round(scrollDist / (PLAYER_CONFIG.HORIZONTAL_SPEED * stepSec));
  for (let i = 0; i < steps; i++) {
    seqSpawner.update(stepSec);
  }
  assert.equal(
    seqSpawner.isSafeForInvincibilityExpiration(PLAYER_CONFIG.START_X, 16, 340, true, false),
    false,
    'Player inside an active obstacle sequence must hold pending Invincibility'
  );
  seqSpawner.destroy();

  // 7D. TestingMode retains all restored gap, rescue, and safe-expiration controls
  const testingModeSrc = fs.readFileSync(
    path.resolve(projectRoot, 'src/dev/TestingMode.ts'),
    'utf8'
  );
  for (const label of [
    "'Ground Gap'",
    "'Gap Death (No Wings)'",
    "'Gap + Spike'",
    "'Trigger Rescue'",
    "'Gap + Invinc'",
    "'2x Gaps (Invinc)'",
    "'Timer -> 0.5s'",
    "'Invinc -> Gap'",
    "'Invinc -> Spike'",
  ]) {
    assert.ok(testingModeSrc.includes(label), `TestingMode missing button ${label}`);
  }
}

// 8. Continuous Ground-Baseline Gap Protection Physics Simulation (All 10 Scenarios)
{
  const BASELINE_Y = WORLD_CONFIG.GROUND_Y - PLAYER_CONFIG.HEIGHT / 2;
  const HALF_W = PLAYER_CONFIG.WIDTH / 2;

  function runGapSimulation({ initialBuff, fastForwardMs = null, gapXs, jumpAtFrame = null, maxFrames = 140 }) {
    const scene = createMockScene();
    const gGroup = new MockGroup(scene);
    const pGroup = new MockGroup(scene);
    const hGroup = new MockGroup(scene);
    const cGroup = new MockGroup(scene);
    const patA = {
      id: 'sim-flat-a',
      name: 'Sim Flat A',
      category: 'JUMP',
      intensity: 'LOW',
      width: 900,
      platforms: [],
      hazards: [],
    };
    const patB = { ...patA, id: 'sim-flat-b', name: 'Sim Flat B' };
    const spawner = new ObstacleSpawner(
      scene,
      new PatternGenerator({ patterns: [patA, patB], seed: 21 }),
      pGroup,
      hGroup,
      'BLUE',
      PLAYER_CONFIG.HORIZONTAL_SPEED,
      gGroup,
      cGroup
    );
    spawner.initialize();

    for (const [gx, gw] of gapXs) {
      spawner.carveTestGap(gx, gw);
    }

    const bm = new BuffManager();
    const hud = new BuffHud(scene);
    if (initialBuff) {
      bm.applyCollectible(initialBuff);
      if (fastForwardMs !== null) {
        bm.fastForwardActiveTimedToMs(fastForwardMs);
      }
    }

    const dt = 1 / 60;
    const dtMs = dt * 1000;
    let y = BASELINE_Y;
    let vy = 0;
    let fellToDeath = false;
    let maxY = y;
    let minY = y;
    let maxAbsVyWhileNotJumping = 0;
    let sawWingsActiveOverGap = false;
    let sawPendingHudSafeExit = false;
    let wingsConsumedFrame = -1;
    let invincExpiredFrame = -1;
    let jumped = false;

    for (let frame = 0; frame < maxFrames; frame++) {
      // Simulate jump trigger cleanly on demand
      if (jumpAtFrame !== null && frame === jumpAtFrame) {
        vy = PLAYER_CONFIG.JUMP_VELOCITY;
        jumped = true;
      }

      // PRE_UPDATE (gravity + collision against GroundSegment or gapProtectionFloor)
      vy += PHYSICS_CONFIG.GRAVITY_Y * dt;
      y += vy * dt;

      const hasRealFloorTop =
        y <= WORLD_CONFIG.GROUND_Y + 2 &&
        spawner.hasAnyGroundSegmentOverlap(
          PLAYER_CONFIG.START_X - HALF_W,
          PLAYER_CONFIG.START_X + HALF_W
        );
      const hasGapProtectionFloor =
        y <= WORLD_CONFIG.GROUND_Y + 2 && bm.isGapProtectionActive();

      let grounded = false;
      if ((hasRealFloorTop || hasGapProtectionFloor) && y >= BASELINE_Y && vy >= 0) {
        y = BASELINE_Y;
        vy = 0;
        grounded = true;
      }

      const isGroundedOnGroundSurface =
        grounded && Math.abs(vy) <= 5 && Math.abs(y - BASELINE_Y) <= 4;
      const isFallingOrAirborne = !grounded || vy > 5;

      // UPDATE
      spawner.update(dt);

      const wasInv = bm.isInvincible();
      const canSafelyExpire =
        bm.getActiveBuff() === 'INVINCIBILITY'
          ? spawner.isSafeForInvincibilityExpiration(
              PLAYER_CONFIG.START_X,
              HALF_W,
              PLAYER_CONFIG.HORIZONTAL_SPEED,
              isGroundedOnGroundSurface,
              isFallingOrAirborne
            )
          : true;

      bm.update(dtMs, canSafelyExpire);
      if (wasInv && !bm.isInvincible() && invincExpiredFrame === -1) {
        invincExpiredFrame = frame;
      }

      const isOverOpenGap = !spawner.hasAnyGroundSegmentOverlap(
        PLAYER_CONFIG.START_X - HALF_W,
        PLAYER_CONFIG.START_X + HALF_W
      );
      if (isOverOpenGap && bm.hasWings()) {
        sawWingsActiveOverGap = true;
      }

      const safeReturn = spawner.hasSafeGroundFootprint(PLAYER_CONFIG.START_X, HALF_W);
      const wingsRes = bm.updateGapCrossingState(isOverOpenGap, isGroundedOnGroundSurface, safeReturn);
      if (wingsRes.consumedWings && wingsConsumedFrame === -1) {
        wingsConsumedFrame = frame;
      }

      hud.sync(bm);
      if (bm.isInvincibilityPendingExpiration() && hud.valueText.text === 'SAFE EXIT') {
        sawPendingHudSafeExit = true;
      }

      if (!jumped) {
        maxY = Math.max(maxY, y);
        minY = Math.min(minY, y);
        maxAbsVyWhileNotJumping = Math.max(maxAbsVyWhileNotJumping, Math.abs(vy));
      }

      if (y - PLAYER_CONFIG.HEIGHT / 2 > WORLD_CONFIG.FALL_DEATH_Y) {
        fellToDeath = true;
        break;
      }
    }

    const noArbitraryBridges = [...gGroup.children].every((seg) => !seg.isOneWayBridge());
    hud.destroy();
    spawner.destroy();

    return {
      fellToDeath,
      finalY: y,
      finalVy: vy,
      maxY,
      minY,
      maxAbsVyWhileNotJumping,
      sawWingsActiveOverGap,
      sawPendingHudSafeExit,
      wingsConsumedFrame,
      invincExpiredFrame,
      finalBuff: bm.getActiveBuff(),
      noArbitraryBridges,
    };
  }

  // (1) No buff + gap = normal fall & death
  const noBuff = runGapSimulation({ initialBuff: null, gapXs: [[260, 160]] });
  assert.equal(noBuff.fellToDeath, true, 'No buff over gap must fall past FALL_DEATH_Y');

  // (2) Shield + gap = normal fall & death (Shield never protects gaps)
  const shieldGap = runGapSimulation({ initialBuff: 'SHIELD', gapXs: [[260, 160]] });
  assert.equal(shieldGap.fellToDeath, true, 'Shield must not protect against gaps');

  // (3, 4, 8, 9, 10) Wings + 1 gap = exact baseline Y = 428, vy = 0, no bridges, consumed after exit, 2nd gap kills, jump after works
  const wingsOneGap = runGapSimulation({
    initialBuff: 'WINGS',
    gapXs: [[260, 150]],
    maxFrames: 90,
  });
  assert.equal(wingsOneGap.fellToDeath, false);
  assert.equal(wingsOneGap.minY, BASELINE_Y);
  assert.equal(wingsOneGap.maxY, BASELINE_Y);
  assert.equal(wingsOneGap.maxAbsVyWhileNotJumping, 0);
  assert.equal(wingsOneGap.sawWingsActiveOverGap, true, 'Wings remain equipped while crossing gap');
  assert.ok(wingsOneGap.wingsConsumedFrame > 0, 'Wings must consume once real ground returns');
  assert.equal(wingsOneGap.finalBuff, null, 'Wings buff cleared after crossing 1 gap');
  assert.equal(wingsOneGap.noArbitraryBridges, true, 'Must not spawn bridges above/at gaps');

  // Wings + 2 consecutive gaps: survives 1st gap at baseline, then falls in 2nd gap!
  const wingsTwoGaps = runGapSimulation({
    initialBuff: 'WINGS',
    gapXs: [
      [260, 140],
      [490, 160],
    ],
    maxFrames: 160,
  });
  assert.equal(wingsTwoGaps.fellToDeath, true, 'After crossing 1 gap with Wings, 2nd gap must kill');
  assert.ok(wingsTwoGaps.wingsConsumedFrame > 0);

  // Normal jumping after Wings gap crossing lands back cleanly at BASELINE_Y
  const wingsJumpAfter = runGapSimulation({
    initialBuff: 'WINGS',
    gapXs: [[260, 130]],
    jumpAtFrame: 70, // ~1.16s after crossing, back on ground
    maxFrames: 140,
  });
  assert.equal(wingsJumpAfter.fellToDeath, false);
  assert.equal(wingsJumpAfter.finalY, BASELINE_Y);
  assert.equal(wingsJumpAfter.finalVy, 0);

  // (5, 6, 8, 9) Invincibility + consecutive gaps = continuous ground baseline, stays active
  const invMultiGap = runGapSimulation({
    initialBuff: 'INVINCIBILITY',
    gapXs: [
      [260, 140],
      [480, 150],
      [710, 140],
    ],
    maxFrames: 160,
  });
  assert.equal(invMultiGap.fellToDeath, false);
  assert.equal(invMultiGap.minY, BASELINE_Y);
  assert.equal(invMultiGap.maxY, BASELINE_Y);
  assert.equal(invMultiGap.maxAbsVyWhileNotJumping, 0);
  assert.equal(invMultiGap.finalBuff, 'INVINCIBILITY', 'Crossing multiple gaps must not consume Invincibility');
  assert.equal(invMultiGap.noArbitraryBridges, true);

  // (7) Invincibility expiration mid-gap: timer reaches 0 inside gap [280, 440],
  // HUD shows SAFE EXIT, player stays at baseline (never drops), expires once safe continuous ground reached!
  const invMidGapExpire = runGapSimulation({
    initialBuff: 'INVINCIBILITY',
    fastForwardMs: 420, // expires while crossing gap [280, 440] (start at x=220 -> enters ~180ms, exits ~650ms)
    gapXs: [[280, 160]],
    maxFrames: 140,
  });
  assert.equal(invMidGapExpire.fellToDeath, false, 'Mid-gap timer expiration must NOT drop player');
  assert.equal(invMidGapExpire.minY, BASELINE_Y);
  assert.equal(invMidGapExpire.maxY, BASELINE_Y);
  assert.equal(invMidGapExpire.maxAbsVyWhileNotJumping, 0);
  assert.equal(invMidGapExpire.sawPendingHudSafeExit, true, 'HUD must display SAFE EXIT mid-gap');
  assert.ok(invMidGapExpire.invincExpiredFrame > 0, 'Must expire once safe ground reached');
  assert.equal(invMidGapExpire.finalBuff, null);
}

console.log(
  JSON.stringify(
    {
      singleSlotBuffReplacementAndWingsChecks: 'PASS',
      invincibilityGapAndSafeExpirationChecks: 'PASS',
      continuousBaselineGapProtectionChecks: 'PASS',
      buffHudChecks: 'PASS',
      heartPersistenceChecks: 'PASS',
      collectibleSinglePickupChecks: 'PASS',
      groundGapAndSafeRevivalChecks: 'PASS',
      devTestingHelpersChecks: 'PASS',
      sequenceFairnessRegressionChecks: 'PASS',
      shutdownOrderingChecks: 'PASS',
    },
    null,
    2
  )
);
