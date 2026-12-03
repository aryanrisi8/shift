import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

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
    this.destroyed = false;
  }
  setOrigin() { return this; }
  setTexture(k) { this.textureKey = k; return this; }
  setAlpha() { return this; }
  setDepth() { return this; }
  setVisible() { return this; }
  setSize(w, h) { this.width = w; this.height = h; return this; }
  destroy() {
    if (!this.scene) return;
    this.destroyed = true;
    this.scene = undefined;
    this.body = undefined;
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
    // Mirrors Phaser.GameObjects.Group#remove accessing this.children.contains(child)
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
    TileSprite: MockTileSprite,
  },
  Physics: {
    Arcade: {
      Sprite: MockTileSprite,
    },
  },
};

const cache = {};
const { STORAGE_KEYS, SCORE_CONFIG, DIMENSION_CONFIG } = loadTsModule('src/config/constants.ts', cache);
const { ScoreManager } = loadTsModule('src/systems/ScoreManager.ts', cache);
const { DimensionManager } = loadTsModule('src/systems/DimensionManager.ts', cache);
const { PatternGenerator } = loadTsModule('src/systems/PatternGenerator.ts', cache);
const { ObstacleSpawner } = loadTsModule('src/systems/ObstacleSpawner.ts', cache);

// 1. Score calculation from actual world movement (100px = 1m, whole metres)
{
  const storage = new MemoryStorage();
  const score = new ScoreManager(storage);
  assert.equal(score.getDistanceMetres(), 0);
  assert.equal(score.getBestDistance(), 0);

  score.addDistancePixels(99.9);
  assert.equal(score.getDistanceMetres(), 0);

  score.addDistancePixels(0.2);
  assert.equal(score.getDistanceMetres(), 1);

  score.addDistancePixels(340 * 10); // 10 seconds @ 340 px/s = 3400 px = 34m
  assert.equal(score.getDistanceMetres(), 35);

  // Ignore invalid / negative increments
  score.addDistancePixels(-500);
  score.addDistancePixels(Number.NaN);
  assert.equal(score.getDistanceMetres(), 35);

  // Commit final score & new record persistence
  const result = score.commitFinalScore();
  assert.deepEqual(result, {
    finalDistance: 35,
    bestDistance: 35,
    isNewRecord: true,
  });
  assert.equal(score.isLocked(), true);
  assert.equal(storage.getItem(STORAGE_KEYS.BEST_DISTANCE), '35');

  // Distance stops accumulating after death/lock
  score.addDistancePixels(1000);
  assert.equal(score.getDistanceMetres(), 35);
}

// 2. Subsequent run: loads persisted best score and detects non-record vs new record
{
  const storage = new MemoryStorage({ [STORAGE_KEYS.BEST_DISTANCE]: '42' });
  const run1 = new ScoreManager(storage);
  assert.equal(run1.getBestDistance(), 42);
  run1.addDistancePixels(42 * SCORE_CONFIG.PIXELS_PER_METRE);
  const res1 = run1.commitFinalScore();
  assert.deepEqual(res1, {
    finalDistance: 42,
    bestDistance: 42,
    isNewRecord: false, // Tie is not a new record
  });

  const run2 = new ScoreManager(storage);
  run2.addDistancePixels(43 * SCORE_CONFIG.PIXELS_PER_METRE);
  const res2 = run2.commitFinalScore();
  assert.deepEqual(res2, {
    finalDistance: 43,
    bestDistance: 43,
    isNewRecord: true,
  });
  assert.equal(storage.getItem(STORAGE_KEYS.BEST_DISTANCE), '43');
}

// 3. Corrupt, negative, null, or throwing storage graceful fallback
{
  for (const badVal of ['abc', '-15', 'Infinity', 'NaN']) {
    const s = new ScoreManager(new MemoryStorage({ [STORAGE_KEYS.BEST_DISTANCE]: badVal }));
    assert.equal(s.getBestDistance(), 0);
  }

  const throwingStorage = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
  const safeScore = new ScoreManager(throwingStorage);
  assert.equal(safeScore.getBestDistance(), 0);
  safeScore.addDistancePixels(550);
  const res = safeScore.commitFinalScore();
  assert.deepEqual(res, {
    finalDistance: 5,
    bestDistance: 5,
    isNewRecord: true,
  });

  const nullStorageScore = new ScoreManager(null);
  nullStorageScore.addDistancePixels(250);
  assert.deepEqual(nullStorageScore.commitFinalScore(), {
    finalDistance: 2,
    bestDistance: 2,
    isNewRecord: true,
  });
}

// 4. DimensionManager death lock & fresh restart reset behavior
{
  const dim = new DimensionManager(DIMENSION_CONFIG.INITIAL_DIMENSION);
  assert.equal(dim.getActiveDimension(), 'BLUE');
  assert.equal(dim.requestSwitch(), true);
  assert.equal(dim.getActiveDimension(), 'ORANGE');

  // On game over: switching disabled
  dim.setSwitchingEnabled(false);
  dim.update(500);
  assert.equal(dim.requestSwitch(), false);
  assert.equal(dim.getActiveDimension(), 'ORANGE');

  // Fresh instance on scene restart starts in BLUE
  const freshDim = new DimensionManager(DIMENSION_CONFIG.INITIAL_DIMENSION);
  assert.equal(freshDim.getActiveDimension(), 'BLUE');
  assert.equal(freshDim.canSwitch(), true);
}

// 5. ObstacleSpawner shutdown lifecycle regression checks (Phaser UpdateList Group.destroy ordering)
{
  const createMockScene = () => ({
    add: { existing: () => {} },
    physics: {
      add: {
        existing: (obj) => {
          obj.body = new MockBody();
        },
      },
    },
  });

  // Case A: Phaser UpdateList destroys Groups BEFORE ObstacleSpawner.destroy() runs on scene.restart()
  const sceneA = createMockScene();
  const pGroupA = new MockGroup(sceneA);
  const hGroupA = new MockGroup(sceneA);
  const spawnerA = new ObstacleSpawner(
    sceneA,
    new PatternGenerator({ seed: 123 }),
    pGroupA,
    hGroupA,
    'BLUE',
    340
  );
  spawnerA.initialize();
  const infoBeforeA = spawnerA.getDebugInfo();
  assert.ok(infoBeforeA.activePlatforms + infoBeforeA.activeHazards > 0);

  // Simulate Phaser UpdateList.shutdown() destroying Groups first (sets children = undefined)
  pGroupA.destroy(true);
  hGroupA.destroy(true);
  assert.equal(pGroupA.children, undefined);

  // Must not throw TypeError: Cannot read properties of undefined (reading 'contains')
  spawnerA.destroy();
  spawnerA.destroy(); // Idempotent second call
  const infoAfterA = spawnerA.getDebugInfo();
  assert.equal(infoAfterA.activePlatforms, 0);
  assert.equal(infoAfterA.activeHazards, 0);

  // Case B: ObstacleSpawner.destroy() called BEFORE Groups are destroyed
  const sceneB = createMockScene();
  const pGroupB = new MockGroup(sceneB);
  const hGroupB = new MockGroup(sceneB);
  const spawnerB = new ObstacleSpawner(
    sceneB,
    new PatternGenerator({ seed: 456 }),
    pGroupB,
    hGroupB,
    'BLUE',
    340
  );
  spawnerB.initialize();
  const trackedChildren = [...pGroupB.children, ...hGroupB.children];
  assert.ok(trackedChildren.length > 0);

  spawnerB.destroy();
  assert.equal(pGroupB.children.size, 0);
  assert.equal(hGroupB.children.size, 0);
  assert.ok(trackedChildren.every((c) => c.destroyed));
  pGroupB.destroy(true);
  hGroupB.destroy(true);
  spawnerB.destroy(); // Still safe after groups destroyed
}

console.log(
  JSON.stringify(
    {
      scoreAndStorageChecks: 'PASS',
      deathLockAndRestartResetChecks: 'PASS',
      spawnerShutdownLifecycleChecks: 'PASS',
      storageKey: STORAGE_KEYS.BEST_DISTANCE,
      pixelsPerMetre: SCORE_CONFIG.PIXELS_PER_METRE,
    },
    null,
    2
  )
);
