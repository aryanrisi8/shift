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
  setSize(w, h) { this.width = w; this.height = h; return this; }
  setOffset(x, y) { this.offsetX = x; this.offsetY = y; return this; }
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
  }
  setOrigin() { return this; }
  setTexture(k) { this.textureKey = k; return this; }
  setAlpha(a) { this.alpha = a; return this; }
  setDepth(d) { this.depth = d; return this; }
  setSize(w, h) { this.width = w; this.height = h; return this; }
  destroy() {
    if (!this.scene) return;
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
    if (!this.children.has(child)) return this;
    this.children.delete(child);
    if (destroyChild) child.destroy();
    return this;
  }
  destroy(destroyChildren = false) {
    if (!this.scene) return;
    if (destroyChildren) {
      for (const c of [...this.children]) c.destroy();
    }
    this.children.clear();
    this.scene = undefined;
  }
}

const phaserMock = {
  GameObjects: { TileSprite: MockSpriteBase },
  Physics: { Arcade: { Sprite: MockSpriteBase } },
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
    if (req === 'phaser') return phaserMock;
    if (req.startsWith('.')) {
      const target = path.resolve(path.dirname(abs), req + '.ts');
      return loadTsModule(path.relative(projectRoot, target), cache);
    }
    throw new Error(`Unsupported require: ${req}`);
  };

  const fn = new Function('exports', 'require', 'module', cjsCode);
  fn(mod.exports, localRequire, mod);
  return mod.exports;
}

function createMockScene() {
  return {
    add: { existing: () => {} },
    physics: {
      add: {
        existing: (obj) => {
          obj.body = new MockBody();
        },
      },
    },
  };
}

const cache = {};
const constants = loadTsModule('src/config/constants.ts', cache);
const { DIFFICULTY_CONFIG, PLAYER_CONFIG, STORAGE_KEYS, WORLD_CONFIG } = constants;
const { OBSTACLE_PATTERNS } = loadTsModule('src/config/patterns.ts', cache);
const {
  PRECISION_UNSCALED_SHORT_PLATFORM_IDS,
  PRECISION_UNSCALED_SHORT_STRIP_IDS,
  SCALED_GAP_PATTERN_IDS,
  resolvePatternGeometryForSpeed,
} = loadTsModule('src/config/patternGeometry.ts', cache);
const {
  PRECOMPUTED_BLOCKED_PATTERNS_BY_SPEED,
  isPrecomputedMatrixValid,
} = loadTsModule('src/config/precomputedSpeedFairness.ts', cache);
const {
  evaluatePatternRouteAtSpeed,
  isPatternCollectibleFairAtSpeed,
} = loadTsModule('src/systems/PatternRouteEvaluator.ts', cache);
const {
  DifficultyManager,
  clearGlobalDifficultySpeedCache,
} = loadTsModule('src/systems/DifficultyManager.ts', cache);
const { PatternGenerator } = loadTsModule('src/systems/PatternGenerator.ts', cache);
const { ObstacleSpawner } = loadTsModule('src/systems/ObstacleSpawner.ts', cache);
const { ScoreManager } = loadTsModule('src/systems/ScoreManager.ts', cache);
const { BuffManager } = loadTsModule('src/systems/BuffManager.ts', cache);
const { HeartInventory } = loadTsModule('src/systems/HeartInventory.ts', cache);
const { GameOverOverlay } = loadTsModule('src/ui/GameOverOverlay.ts', cache);
const { RevivalOverlay } = loadTsModule('src/ui/RevivalOverlay.ts', cache);

// 1-5, 14. Phase milestones, smooth speed continuity, monotonicity, max cap, reset
{
  const dm = new DifficultyManager();
  assert.equal(dm.getDistanceMetres(), 0);
  assert.equal(dm.getPhase(), 'LEARNING');
  assert.equal(dm.getScrollSpeed(), DIFFICULTY_CONFIG.BASE_SCROLL_SPEED);

  let prevSpeed = dm.getScrollSpeed();
  for (let m = 1; m <= 5500; m += 1) {
    const res = dm.updateFromDistance(m);
    const speed = dm.getScrollSpeed();
    assert.ok(speed >= prevSpeed, `Speed decreased at ${m}m: ${prevSpeed} -> ${speed}`);
    assert.ok(
      speed <= DIFFICULTY_CONFIG.MAX_SCROLL_SPEED,
      `Speed exceeded max at ${m}m: ${speed}`
    );
    // Smooth continuity: <= 0.1 px/s per metre even directly across milestone boundaries
    assert.ok(
      speed - prevSpeed <= 0.1,
      `Abrupt speed jump at ${m}m: ${prevSpeed} -> ${speed}`
    );

    if (m < 500) assert.equal(dm.getPhase(), 'LEARNING');
    else if (m < 1500) assert.equal(dm.getPhase(), 'BUILDING');
    else if (m < 3000) assert.equal(dm.getPhase(), 'CHALLENGING');
    else assert.equal(dm.getPhase(), 'MASTERY');

    if (m === 500 || m === 1500 || m === 3000) {
      assert.equal(res.phaseChanged, true, `Expected phase transition at ${m}m`);
    }
    prevSpeed = speed;
  }

  assert.equal(dm.getScrollSpeed(), DIFFICULTY_CONFIG.MAX_SCROLL_SPEED);

  // Monotonic during normal run even if smaller distance passed without allowDecrease
  dm.updateFromDistance(100);
  assert.equal(dm.getDistanceMetres(), 5500);
  assert.equal(dm.getScrollSpeed(), DIFFICULTY_CONFIG.MAX_SCROLL_SPEED);

  // Extremely large distance still respects MAX_SCROLL_SPEED
  dm.updateFromDistance(50000);
  assert.equal(dm.getScrollSpeed(), DIFFICULTY_CONFIG.MAX_SCROLL_SPEED);

  // Reset restores LEARNING & base speed cleanly
  dm.reset();
  assert.equal(dm.getDistanceMetres(), 0);
  assert.equal(dm.getPhase(), 'LEARNING');
  assert.equal(dm.getScrollSpeed(), DIFFICULTY_CONFIG.BASE_SCROLL_SPEED);
}

// 6. All scrolling entities in ObstacleSpawner stay 1:1 synchronized across changing speeds
{
  const scene = createMockScene();
  const gGroup = new MockGroup(scene);
  const pGroup = new MockGroup(scene);
  const hGroup = new MockGroup(scene);
  const cGroup = new MockGroup(scene);
  const dm = new DifficultyManager();
  const gen = new PatternGenerator({ difficultyManager: dm, seed: 33 });
  const spawner = new ObstacleSpawner(
    scene,
    gen,
    pGroup,
    hGroup,
    'BLUE',
    dm.getScrollSpeed(),
    gGroup,
    cGroup
  );
  spawner.initialize();

  // Spawn one representative of every entity at known world X positions
  const segBefore = [...gGroup.children][0];
  const plat = pGroup.children.values().next().value;
  const haz = spawner.spawnTestHazard('SHARED', 700);
  const col = spawner.spawnTestCollectible('SHIELD', 650, WORLD_CONFIG.GROUND_Y - 28);

  const testSpeeds = [340, 360, 390, 420, 440];
  for (const speed of testSpeeds) {
    spawner.setScrollSpeed(speed);
    const segX0 = segBefore.x;
    const platX0 = plat.x;
    const hazX0 = haz.x;
    const colX0 = col.x;

    const dt = 0.025;
    spawner.update(dt);
    const expectedDelta = speed * dt;

    assert.ok(Math.abs(segX0 - segBefore.x - expectedDelta) < 1e-6);
    assert.ok(Math.abs(platX0 - plat.x - expectedDelta) < 1e-6);
    assert.ok(Math.abs(hazX0 - haz.x - expectedDelta) < 1e-6);
    assert.ok(Math.abs(colX0 - col.x - expectedDelta) < 1e-6);
  }

  spawner.destroy();
}

// 7-12. Pattern progression, Recovery presence, Anti-repetition, HIGH control, BLUE/ORANGE balance & speed filtering
const phaseSummaries = {};
{
  const phasesToTest = [
    { name: 'LEARNING', distance: 200 },
    { name: 'BUILDING', distance: 950 },
    { name: 'CHALLENGING', distance: 2200 },
    { name: 'MASTERY', distance: 3800 },
  ];

  for (const { name, distance } of phasesToTest) {
    const dm = new DifficultyManager(distance);
    const gen = new PatternGenerator({ difficultyManager: dm, seed: 2026 });

    const catCounts = { JUMP: 0, SWITCH: 0, COMBINATION: 0, RECOVERY: 0 };
    const intCounts = { LOW: 0, MEDIUM: 0, HIGH: 0 };
    let blueCount = 0;
    let orangeCount = 0;
    let consecutiveSameId = 0;
    let consecutiveHigh = 0;
    let maxSameCatStreak = 1;
    let curCatStreak = 1;
    let invalidForSpeedCount = 0;
    let prev = null;

    const draws = 600;
    for (let i = 0; i < draws; i += 1) {
      const pat = gen.nextPattern();
      catCounts[pat.category] += 1;
      intCounts[pat.intensity] += 1;

      if (!dm.isPatternAllowedAtSpeed(pat)) {
        invalidForSpeedCount += 1;
      }

      for (const h of pat.hazards) {
        if (h.dimension === 'BLUE') blueCount += 1;
        else if (h.dimension === 'ORANGE') orangeCount += 1;
      }
      for (const p of pat.platforms) {
        if (p.dimension === 'BLUE') blueCount += 1;
        else if (p.dimension === 'ORANGE') orangeCount += 1;
      }

      if (prev) {
        if (pat.id === prev.id) consecutiveSameId += 1;
        if (pat.intensity === 'HIGH' && prev.intensity === 'HIGH') consecutiveHigh += 1;
        if (pat.category === prev.category) {
          curCatStreak += 1;
          if (curCatStreak > maxSameCatStreak) maxSameCatStreak = curCatStreak;
        } else {
          curCatStreak = 1;
        }
      }
      prev = pat;
    }

    assert.equal(invalidForSpeedCount, 0, `${name} selected speed-invalid pattern`);
    assert.equal(consecutiveSameId, 0, `${name} repeated pattern consecutively`);
    assert.equal(consecutiveHigh, 0, `${name} produced consecutive HIGH patterns`);
    assert.ok(catCounts.RECOVERY >= 25, `${name} recovery count too low: ${catCounts.RECOVERY}`);
    assert.ok(
      blueCount > 0 && orangeCount > 0 && Math.abs(blueCount - orangeCount) / (blueCount + orangeCount) < 0.2,
      `${name} BLUE/ORANGE imbalance (${blueCount} vs ${orangeCount})`
    );

    phaseSummaries[name] = {
      speed: Number(dm.getScrollSpeed().toFixed(1)),
      catCounts,
      intCounts,
      blueCount,
      orangeCount,
      maxSameCatStreak,
    };
  }

  // Verify progression gradient: COMBINATION & HIGH strictly increase from LEARNING -> MASTERY, while LOW eases down
  assert.ok(
    phaseSummaries.MASTERY.catCounts.COMBINATION > phaseSummaries.LEARNING.catCounts.COMBINATION,
    'COMBINATION frequency should grow from LEARNING to MASTERY'
  );
  assert.ok(
    phaseSummaries.MASTERY.intCounts.HIGH > phaseSummaries.BUILDING.intCounts.HIGH &&
      phaseSummaries.BUILDING.intCounts.HIGH > phaseSummaries.LEARNING.intCounts.HIGH,
    'HIGH-intensity frequency should grow smoothly across phases'
  );
  assert.ok(
    phaseSummaries.MASTERY.intCounts.LOW < phaseSummaries.LEARNING.intCounts.LOW,
    'LOW-intensity dominance should taper gently into MASTERY'
  );
}

// 12-13. Route solver & DifficultyManager agreement across milestone speeds + speed-excluded pattern checks
{
  const dm = new DifficultyManager();
  const phaseSpeeds = [340, 360, 390, 420, 440];
  const solverReport = {};

  assert.equal(DifficultyManager.computeScrollSpeedForDistance(0), 340);
  assert.equal(DifficultyManager.computeScrollSpeedForDistance(500), 360);
  assert.equal(DifficultyManager.computeScrollSpeedForDistance(1500), 390);
  assert.equal(DifficultyManager.computeScrollSpeedForDistance(3000), 420);
  assert.equal(DifficultyManager.computeScrollSpeedForDistance(4500), 440);
  assert.equal(DifficultyManager.computeScrollSpeedForDistance(9000), 440);

  for (const speed of phaseSpeeds) {
    const allowedSet = new Set();
    const blockedAtSolver = [];
    for (const pat of OBSTACLE_PATTERNS) {
      const resolved = resolvePatternGeometryForSpeed(pat, speed);
      const route = evaluatePatternRoutes(resolved, constants, {
        scrollSpeed: speed,
        hazardMarginPx: 5,
        extraCooldownMs: 45,
        minDwellSteps: 3,
        edgeMarginPx: 6,
      });
      if (route.passable) {
        allowedSet.add(pat.id);
      } else {
        blockedAtSolver.push(pat.id);
      }
      // At exact quantized speeds matching DIFFICULTY_CONFIG, DifficultyManager must also block solver-invalid patterns
      if (speed % DIFFICULTY_CONFIG.SPEED_QUANTIZE_STEP === 0 && !route.passable) {
        assert.equal(
          dm.isPatternAllowedAtSpeed(pat, speed),
          false,
          `DifficultyManager must reject solver-failing pattern ${pat.id} at ${speed} px/s`
        );
      }
    }
    // Verify all 156 scaled patterns remain fair across [340, 360, 390, 420, 440]
    assert.equal(allowedSet.size, OBSTACLE_PATTERNS.length, `Blocked patterns at ${speed}: ${blockedAtSolver.join(', ')}`);
    solverReport[speed] = {
      passCount: allowedSet.size,
      blockedCount: blockedAtSolver.length,
      blockedSample: blockedAtSolver.slice(0, 8),
    };
  }

  // Construct an explicit synthetic pattern valid at 340 px/s but invalid at 440 px/s to prove generator exclusion
  const baseSafeOpener = OBSTACLE_PATTERNS.find((p) => p.id === 'jump-shared-single-early');
  const recoveryRef = OBSTACLE_PATTERNS.find((p) => p.category === 'RECOVERY');
  assert.ok(baseSafeOpener && recoveryRef);
  const syntheticTightPattern = {
    id: 'synthetic-tight-rhythm-test',
    name: 'Synthetic Tight Rhythm',
    category: 'JUMP',
    intensity: 'MEDIUM',
    width: 900,
    platforms: [],
    hazards: [
      { offsetX: 24, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 300, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 576, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
      { offsetX: 852, bottomOffsetFromGround: 0, dimension: 'SHARED', formation: 'SINGLE' },
    ],
  };

  assert.equal(dm.isPatternAllowedAtSpeed(syntheticTightPattern, 340), true, 'Valid at base speed');
  assert.equal(dm.isPatternAllowedAtSpeed(syntheticTightPattern, 440), false, 'Invalid at max speed');

  const dmMax = new DifficultyManager(4500);
  const filteredGen = new PatternGenerator({
    patterns: [baseSafeOpener, syntheticTightPattern, recoveryRef],
    difficultyManager: dmMax,
    seed: 99,
  });
  for (let i = 0; i < 40; i += 1) {
    const picked = filteredGen.nextPattern();
    assert.notEqual(
      picked.id,
      syntheticTightPattern.id,
      'Generator must never select speed-invalid pattern at 440 px/s'
    );
  }

  // 15-16. Test distance updates set both distances consistently without corrupting stored best score
  const mem = new MemoryStorage({ [STORAGE_KEYS.BEST_DISTANCE]: '420' });
  const score = new ScoreManager(mem);
  const dmTest = new DifficultyManager();
  for (const dist of [0, 500, 1500, 3000, 5000]) {
    score.setDistanceMetres(dist);
    assert.equal(score.getActualWorldDistanceMetres(), dist);
    assert.equal(score.getDistanceMetres(), dist);
    dmTest.updateFromDistance(score.getActualWorldDistanceMetres(), true);
    assert.equal(score.getBestDistance(), 420);
    assert.equal(mem.getItem(STORAGE_KEYS.BEST_DISTANCE), '420');
  }
  assert.equal(dmTest.getPhase(), 'MASTERY');
  assert.equal(dmTest.getScrollSpeed(), 440);

  // Verify BuffManager speed-scaled safe expiration window widens cleanly at 440 px/s (660px lookahead vs 510px at 340 px/s)
  const scene = createMockScene();
  const gGroup = new MockGroup(scene);
  const pGroup = new MockGroup(scene);
  const hGroup = new MockGroup(scene);
  const spawner = new ObstacleSpawner(
    scene,
    new PatternGenerator({ patterns: [baseSafeOpener, recoveryRef], seed: 7 }),
    pGroup,
    hGroup,
    'BLUE',
    440,
    gGroup
  );
  spawner.initialize();
  spawner.carveTestGap(PLAYER_CONFIG.START_X + 600, 120); // 600px ahead: safe at 340 (510px), UNSAFE at 440 (660px)!
  assert.equal(
    spawner.isSafeForInvincibilityExpiration(PLAYER_CONFIG.START_X, 16, 340, true, false),
    true
  );
  assert.equal(
    spawner.isSafeForInvincibilityExpiration(PLAYER_CONFIG.START_X, 16, 440, true, false),
    false,
    'Safe expiration lookahead must widen at 440 px/s'
  );
  const bm = new BuffManager();
  bm.applyCollectible('INVINCIBILITY');
  assert.equal(bm.isGapProtectionActive(), true);
  spawner.destroy();

  // 17. Separate Actual World Distance vs 2X Score Distance Invariants (All 8 Cases)
  {
    const run1xStorage = new MemoryStorage();
    const run2xStorage = new MemoryStorage();
    const score1x = new ScoreManager(run1xStorage);
    const score2x = new ScoreManager(run2xStorage);
    const dm1x = new DifficultyManager();
    const dm2x = new DifficultyManager();

    // (1) Without 2X, score distance and actual distance advance identically
    const stepPixels = 200 * 100; // 200m world travel
    score1x.addDistancePixels(stepPixels, 1);
    assert.equal(score1x.getActualWorldDistanceMetres(), 200);
    assert.equal(score1x.getDistanceMetres(), 200);
    dm1x.updateFromDistance(score1x.getActualWorldDistanceMetres());

    // (2 & 3) Same physical 200m travel with 1X then 200m with 2X (total actual = 400m < 500m, score = 600m >= 500m!)
    score2x.addDistancePixels(200 * 100, 1);
    const buff2x = new BuffManager();
    buff2x.applyCollectible('MULTIPLIER_2X');
    assert.equal(buff2x.getScoreMultiplier(), 2);

    score2x.addDistancePixels(200 * 100, buff2x.getScoreMultiplier());
    score1x.addDistancePixels(200 * 100, 1);

    assert.equal(
      score2x.getActualWorldDistanceMetres(),
      score1x.getActualWorldDistanceMetres(),
      'Actual world distance must be identical regardless of 2X multiplier'
    );
    assert.equal(score2x.getActualWorldDistanceMetres(), 400);
    assert.equal(score1x.getDistanceMetres(), 400);
    assert.equal(score2x.getDistanceMetres(), 600, 'With 2X active, score accumulates twice as fast');

    dm1x.updateFromDistance(score1x.getActualWorldDistanceMetres());
    dm2x.updateFromDistance(score2x.getActualWorldDistanceMetres());

    // (4, 5, 6) Phase, scroll speed, and pattern-selection weights stay 100% identical with vs without 2X
    assert.equal(dm2x.getPhase(), 'LEARNING', '2X score reaching 600m must NOT promote actual 400m into BUILDING');
    assert.equal(dm2x.getPhase(), dm1x.getPhase());
    assert.equal(dm2x.getScrollSpeed(), dm1x.getScrollSpeed());
    assert.deepEqual(dm2x.getPatternWeights(), dm1x.getPatternWeights());

    // (7) Restart / reset clears BOTH actual and score distances and restores LEARNING / 340 px/s
    score2x.reset();
    dm2x.reset();
    assert.equal(score2x.getActualWorldDistanceMetres(), 0);
    assert.equal(score2x.getDistanceMetres(), 0);
    assert.equal(dm2x.getPhase(), 'LEARNING');
    assert.equal(dm2x.getScrollSpeed(), DIFFICULTY_CONFIG.BASE_SCROLL_SPEED);

    // Best score commits multiplied score distance without corrupting separation
    const recStorage = new MemoryStorage();
    const recScore = new ScoreManager(recStorage);
    recScore.addDistancePixels(400 * 100, 2); // 400m actual, 800m score
    const final = recScore.commitFinalScore();
    assert.equal(final.finalDistance, 800);
    assert.equal(recScore.getActualWorldDistanceMetres(), 400);
    assert.equal(recScore.getBestDistance(), 800);

    // Ensure GameScene strictly feeds actualWorldDistanceMetres (not score distance) into DifficultyManager
    const gameSceneSrc = fs.readFileSync(
      path.resolve(projectRoot, 'src/scenes/GameScene.ts'),
      'utf8'
    );
    assert.ok(
      gameSceneSrc.includes('this.scoreManager.getActualWorldDistanceMetres()'),
      'GameScene must drive DifficultyManager using actual world distance'
    );
    assert.equal(
      gameSceneSrc.includes('difficultyManager.updateFromDistance(\n      this.scoreManager.getDistanceMetres()'),
      false,
      'GameScene must not pass multiplied score distance into DifficultyManager'
    );
  }

  // 18. Precomputed Speed Fairness Matrix Matches Live Evaluator Across All 15 Buckets
  {
    assert.equal(
      isPrecomputedMatrixValid(),
      true,
      'Precomputed speed fairness checksum must match current patterns & physics constants'
    );

    for (
      let speed = DIFFICULTY_CONFIG.BASE_SCROLL_SPEED;
      speed <= DIFFICULTY_CONFIG.MAX_SCROLL_SPEED;
      speed += DIFFICULTY_CONFIG.SPEED_QUANTIZE_STEP
    ) {
      const liveBlocked = OBSTACLE_PATTERNS.filter((pattern) => {
        const resolved = resolvePatternGeometryForSpeed(pattern, speed);
        const route = evaluatePatternRouteAtSpeed(resolved, {
          scrollSpeed: speed,
          hazardMarginPx: 5,
          extraCooldownMs: 45,
          minDwellSteps: 3,
          edgeMarginPx: 6,
        });
        const collectibleSafe = isPatternCollectibleFairAtSpeed(resolved, speed);
        return !(route.passable && collectibleSafe);
      }).map((p) => p.id);

      assert.deepEqual(
        liveBlocked,
        [...(PRECOMPUTED_BLOCKED_PATTERNS_BY_SPEED[speed] ?? [])],
        `Precomputed matrix drift at speed bucket ${speed}`
      );
    }
  }

  // 19. Speed Cache Hits/Misses, Pool Invalidation & Sub-5ms Run/Restart Performance
  {
    // Unseeded instance proves lazy per-bucket caching & bucket invalidation
    const unseededDm = new DifficultyManager(0, { usePrecomputedSeed: false });
    const unseededGen = new PatternGenerator({
      seed: 1337,
      difficultyManager: unseededDm,
    });

    for (let i = 0; i < 60; i += 1) {
      unseededGen.nextPattern();
    }
    const perfAt340 = unseededDm.getPerfMetrics();
    assert.ok(
      perfAt340.routeEvaluations > 0 && perfAt340.routeEvaluations <= 156,
      `Expected <= 156 cold evaluations at 340 px/s, got ${perfAt340.routeEvaluations}`
    );
    assert.ok(
      perfAt340.poolCacheHits >= 50,
      `Expected pool cache reuse across repeated 340 px/s draws, got ${perfAt340.poolCacheHits}`
    );

    const evalsBeforeRepeat = perfAt340.routeEvaluations;
    for (let i = 0; i < 40; i += 1) {
      unseededGen.nextPattern();
    }
    assert.equal(
      unseededDm.getPerfMetrics().routeEvaluations,
      evalsBeforeRepeat,
      'Repeated selection at same quantized speed must trigger 0 route evaluations'
    );

    // Crossing into 350 px/s bucket must invalidate poolCache once and evaluate cleanly
    unseededDm.updateFromDistance(100); // 346.4 px/s -> quantizes to 350
    assert.equal(unseededDm.quantizeSpeed(), 350);
    unseededGen.nextPattern();
    const perfAt350 = unseededDm.getPerfMetrics();
    assert.ok(
      perfAt350.poolCacheMisses > perfAt340.poolCacheMisses,
      'Speed-bucket change (340 -> 350) must invalidate cached allowed pool'
    );
    assert.ok(
      perfAt350.routeEvaluations > evalsBeforeRepeat,
      'Unseeded bucket change to 350 px/s must evaluate newly quantized bucket'
    );

    // Precomputed seeded DifficultyManager guarantees 0 live route evaluations across 0m -> 5000m & restarts
    clearGlobalDifficultySpeedCache();
    const t0 = performance.now();
    for (let run = 0; run < 12; run += 1) {
      const dm = new DifficultyManager(0);
      const gen = new PatternGenerator({ seed: 9000 + run, difficultyManager: dm });
      for (let dist = 0; dist <= 5000; dist += 125) {
        dm.updateFromDistance(dist);
        gen.nextPattern();
      }
      const metrics = dm.getPerfMetrics();
      assert.equal(metrics.precomputedSeeded, true);
      assert.equal(
        metrics.routeEvaluations,
        0,
        `Seeded run ${run} unexpectedly triggered live route evaluations`
      );
      assert.ok(metrics.poolCacheHits > 0);
    }
    const elapsed12RunsMs = performance.now() - t0;
    assert.ok(
      elapsed12RunsMs < 250,
      `12 full 0m->5000m difficulty sweeps took too long: ${elapsed12RunsMs.toFixed(2)}ms`
    );

    const restartStart = performance.now();
    const warmDm = new DifficultyManager(0);
    const warmGen = new PatternGenerator({ seed: 9999, difficultyManager: warmDm });
    warmGen.nextPattern();
    const warmRestartMs = performance.now() - restartStart;
    assert.ok(
      warmRestartMs < 5,
      `Warm restart initialization + opener took too long: ${warmRestartMs.toFixed(2)}ms`
    );
  }

  // 20. Game Over RESTART Lifecycle, Overlay Interactivity & Listener Cleanup Across 12 Cycles
  {
    function createInteractiveMockScene() {
      const sceneInputListeners = new Map();

      const makeEmitter = () => {
        const listeners = new Map();
        const obj = {
          interactive: false,
          visible: true,
          scene: null,
          x: 0,
          y: 0,
          width: 210,
          height: 44,
          setStrokeStyle() { return this; },
          setFillStyle() { return this; },
          setOrigin() { return this; },
          setText() { return this; },
          setColor() { return this; },
          setVisible(v) { this.visible = v; return this; },
          setDepth() { return this; },
          add() { return this; },
          setInteractive() { this.interactive = true; return this; },
          disableInteractive() { this.interactive = false; return this; },
          on(ev, fn, ctx) {
            if (!listeners.has(ev)) listeners.set(ev, []);
            listeners.get(ev).push({ fn, ctx });
            return this;
          },
          off(ev, fn, ctx) {
            const arr = listeners.get(ev);
            if (!arr) return this;
            listeners.set(
              ev,
              arr.filter((e) => !(e.fn === fn && e.ctx === ctx))
            );
            return this;
          },
          emit(ev, payload) {
            if (!this.interactive) return;
            for (const entry of [...(listeners.get(ev) ?? [])]) {
              entry.fn.call(entry.ctx, payload);
            }
          },
          listenerCount(ev) {
            return (listeners.get(ev) ?? []).length;
          },
          destroy() {
            this.scene = undefined;
            listeners.clear();
          },
        };
        obj.scene = scene;
        return obj;
      };

      const scene = {
        createdObjects: [],
        add: {
          container(x, y) {
            const c = makeEmitter();
            c.x = x;
            c.y = y;
            scene.createdObjects.push(c);
            return c;
          },
          rectangle(x, y, w, h) {
            const r = makeEmitter();
            r.x = x;
            r.y = y;
            r.width = w;
            r.height = h;
            scene.createdObjects.push(r);
            return r;
          },
          text(x, y) {
            const t = makeEmitter();
            t.x = x;
            t.y = y;
            scene.createdObjects.push(t);
            return t;
          },
          existing() {},
        },
        input: {
          on(ev, fn, ctx) {
            if (!sceneInputListeners.has(ev)) sceneInputListeners.set(ev, []);
            sceneInputListeners.get(ev).push({ fn, ctx });
          },
          off(ev, fn, ctx) {
            const arr = sceneInputListeners.get(ev);
            if (!arr) return;
            sceneInputListeners.set(
              ev,
              arr.filter((e) => !(e.fn === fn && e.ctx === ctx))
            );
          },
          emit(ev, payload) {
            for (const entry of [...(sceneInputListeners.get(ev) ?? [])]) {
              entry.fn.call(entry.ctx, payload);
            }
          },
          listenerCount(ev) {
            return (sceneInputListeners.get(ev) ?? []).length;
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

    const storage = new MemoryStorage();
    for (let cycle = 1; cycle <= 12; cycle += 1) {
      const mockScene = createInteractiveMockScene();
      const scoreMgr = new ScoreManager(storage);
      const dm = new DifficultyManager(scoreMgr.getActualWorldDistanceMetres());
      const bm = new BuffManager();
      const hearts = new HeartInventory(storage);
      hearts.setCount(cycle % 2 === 0 ? 1 : 0);

      const gen = new PatternGenerator({ seed: 500 + cycle, difficultyManager: dm });
      const spawner = new ObstacleSpawner(
        mockScene,
        gen,
        new MockGroup(mockScene),
        new MockGroup(mockScene),
        'BLUE',
        dm.getScrollSpeed(),
        new MockGroup(mockScene),
        new MockGroup(mockScene)
      );
      spawner.initialize();

      let restartCount = 0;
      let reviveCount = 0;
      let endRunCount = 0;
      const revivalOverlay = new RevivalOverlay(
        mockScene,
        () => { reviveCount += 1; },
        () => { endRunCount += 1; }
      );
      const gameOverOverlay = new GameOverOverlay(mockScene, () => {
        restartCount += 1;
      });

      // Initially hidden overlays must NOT leave interactive scrims or buttons active
      assert.equal(revivalOverlay.scrim.interactive, false);
      assert.equal(gameOverOverlay.scrim.interactive, false);
      assert.equal(gameOverOverlay.restartButtonBg.interactive, false);

      scoreMgr.addDistancePixels(cycle * 600 * 100, 1);
      dm.updateFromDistance(scoreMgr.getActualWorldDistanceMetres());
      spawner.setScrollSpeed(dm.getScrollSpeed());
      spawner.update(0.016);

      // Simulate Revival Prompt -> END RUN -> Game Over transition
      if (hearts.canRevive()) {
        revivalOverlay.show({
          currentDistance: scoreMgr.getDistanceMetres(),
          heartsRemaining: hearts.getCount(),
          multiplierRemainingMs: 0,
        });
        assert.equal(revivalOverlay.scrim.interactive, true);
        revivalOverlay.endRunButtonBg.emit('pointerup');
        assert.equal(endRunCount, 1);
        revivalOverlay.hide();
        assert.equal(revivalOverlay.scrim.interactive, false);
        assert.equal(revivalOverlay.reviveButtonBg.interactive, false);
        assert.equal(revivalOverlay.endRunButtonBg.interactive, false);
      }

      const finalResult = scoreMgr.commitFinalScore();
      gameOverOverlay.show(finalResult);
      assert.equal(gameOverOverlay.scrim.interactive, true);
      assert.equal(gameOverOverlay.restartButtonBg.interactive, true);

      // Even cycles test slight pointer drift before pointerup; odd cycles test direct button click
      gameOverOverlay.restartButtonBg.emit('pointerdown');
      if (cycle % 2 === 0) {
        mockScene.input.emit('pointerup', {
          x: gameOverOverlay.restartButtonBg.x + 8,
          y: gameOverOverlay.restartButtonBg.y + 8,
        });
        // A redundant button pointerup right after must NOT double-trigger restart
        gameOverOverlay.restartButtonBg.emit('pointerup');
      } else {
        gameOverOverlay.restartButtonBg.emit('pointerup');
      }

      assert.equal(
        restartCount,
        1,
        `Cycle ${cycle}: RESTART button must fire exactly once per click`
      );
      assert.equal(reviveCount, 0);

      spawner.destroy();
      revivalOverlay.destroy();
      gameOverOverlay.destroy();

      assert.equal(
        mockScene.input.listenerCount('pointerup'),
        0,
        `Cycle ${cycle}: Scene input pointerup listener leaked after destroy`
      );
      assert.equal(
        gameOverOverlay.restartButtonBg.listenerCount('pointerup'),
        0,
        `Cycle ${cycle}: Restart button pointerup listener leaked`
      );
    }

    // Verify GameScene async TestingMode generation guard, Shutdown cleanup & TestingMode drawer non-overlap
    const gameSceneSrc = fs.readFileSync(
      path.resolve(projectRoot, 'src/scenes/GameScene.ts'),
      'utf8'
    );
    assert.ok(
      gameSceneSrc.includes('mountGeneration !== this.sceneGeneration'),
      'GameScene must guard async DEV TestingMode import with sceneGeneration'
    );
    assert.ok(
      gameSceneSrc.includes('this.input.enabled = true;'),
      'GameScene.create must ensure scene input is enabled on restart'
    );
    assert.ok(
      gameSceneSrc.includes('keyboard.off(\'keydown-SPACE\'') &&
        gameSceneSrc.includes('keyboard.off(\'keydown-ENTER\'') &&
        gameSceneSrc.includes('this.testingMode?.destroy()'),
      'GameScene.handleShutdown must remove keyboard listeners and TestingMode'
    );

    const testingModeSrc = fs.readFileSync(
      path.resolve(projectRoot, 'src/dev/TestingMode.ts'),
      'utf8'
    );
    const widthMatch = testingModeSrc.match(/this\.drawer\.style\.cssText\s*=[\s\S]*?width:(\d+)px/);
    assert.ok(widthMatch, 'TestingMode drawer CSS must declare explicit width');
    assert.ok(
      Number(widthMatch[1]) <= 360,
      `TestingMode drawer width (${widthMatch[1]}px) must not overlap centered Game Over RESTART button`
    );
  }

  // 21. Speed-Responsive Geometry Scaling Targets, Precision Exemptions & Non-Mutation of Existing Entities
  {
    // Recovery patterns stay unchanged at max speed
    for (const rec of OBSTACLE_PATTERNS.filter((p) => p.category === 'RECOVERY')) {
      assert.equal(resolvePatternGeometryForSpeed(rec, 440), rec, `${rec.id} must stay unchanged`);
    }

    // Precision SHORT platform & SHORT_STRIP exemptions stay unchanged at 440 px/s
    const precPlatPat = OBSTACLE_PATTERNS.find((p) =>
      PRECISION_UNSCALED_SHORT_PLATFORM_IDS.has(p.id)
    );
    assert.ok(precPlatPat);
    const resolvedPrecPlat = resolvePatternGeometryForSpeed(precPlatPat, 440);
    for (let i = 0; i < precPlatPat.platforms.length; i += 1) {
      if (precPlatPat.platforms[i].width === 96) {
        assert.equal(resolvedPrecPlat.platforms[i].width, 96);
      }
    }

    const precStripPat = OBSTACLE_PATTERNS.find((p) =>
      PRECISION_UNSCALED_SHORT_STRIP_IDS.has(p.id)
    );
    assert.ok(precStripPat);
    const resolvedPrecStrip = resolvePatternGeometryForSpeed(precStripPat, 440);
    for (let i = 0; i < precStripPat.hazards.length; i += 1) {
      if ((precStripPat.hazards[i].formation ?? 'SINGLE') === 'SHORT_STRIP') {
        assert.equal(resolvedPrecStrip.hazards[i].width ?? 72, 72);
      }
    }

    // Target dimensions at 340 -> 390 -> 440 px/s match sequence-extended vs standard scaling targets
    const shortPadPat = OBSTACLE_PATTERNS.find((p) => p.id === 'jump-dual-short-pads-over-shared-pit');
    assert.equal(resolvePatternGeometryForSpeed(shortPadPat, 340).platforms[0].width, 96);
    assert.equal(resolvePatternGeometryForSpeed(shortPadPat, 390).platforms[0].width, 102);
    assert.equal(resolvePatternGeometryForSpeed(shortPadPat, 440).platforms[0].width, 116);

    const medPlatPat = OBSTACLE_PATTERNS.find((p) => p.id === 'jump-shared-end-spike-deck');
    assert.ok(medPlatPat);
    assert.equal(resolvePatternGeometryForSpeed(medPlatPat, 340).platforms[0].width, 192);
    assert.equal(resolvePatternGeometryForSpeed(medPlatPat, 390).platforms[0].width, 202);
    assert.equal(resolvePatternGeometryForSpeed(medPlatPat, 440).platforms[0].width, 222);

    const longSeqPat = OBSTACLE_PATTERNS.find((p) => p.id === 'jump-dual-long-spiked-deck');
    assert.ok(longSeqPat);
    assert.equal(resolvePatternGeometryForSpeed(longSeqPat, 340).platforms[0].width, 384);
    assert.equal(resolvePatternGeometryForSpeed(longSeqPat, 390).platforms[0].width, 396);
    assert.equal(resolvePatternGeometryForSpeed(longSeqPat, 440).platforms[0].width, 420);

    // Non-sequence platforms stay at standard 440 px/s targets (108 / 210 / 408)
    const nonSeqMedPat = OBSTACLE_PATTERNS.find((p) => p.id === 'combo-platform-relay-bo-over-shared');
    assert.ok(nonSeqMedPat);
    assert.equal(resolvePatternGeometryForSpeed(nonSeqMedPat, 440).platforms[0].width, 210);

    const longPlatPat = OBSTACLE_PATTERNS.find((p) => p.id === 'jump-shared-pit-long-bridge');
    assert.equal(resolvePatternGeometryForSpeed(longPlatPat, 340).platforms[0].width, 384);
    assert.equal(resolvePatternGeometryForSpeed(longPlatPat, 440).platforms[0].width, 408);

    // Verify platform gaps inside extended sequences do not increase to compensate for longer platforms
    const apexPat = OBSTACLE_PATTERNS.find((p) => p.id === 'combo-apex-cross-guard-finale');
    const apex440 = resolvePatternGeometryForSpeed(apexPat, 440);
    for (let i = 1; i < apex440.platforms.length; i += 1) {
      const baseGap =
        apexPat.platforms[i].offsetX -
        (apexPat.platforms[i - 1].offsetX + apexPat.platforms[i - 1].width);
      const scaledGap =
        apex440.platforms[i].offsetX -
        (apex440.platforms[i - 1].offsetX + apex440.platforms[i - 1].width);
      assert.ok(
        scaledGap <= baseGap,
        `Platform gap ${i - 1}->${i} must not increase (${baseGap} -> ${scaledGap})`
      );
    }

    const singleHazPat = OBSTACLE_PATTERNS.find((p) => p.id === 'jump-shared-triple-rhythm-tight');
    assert.equal(resolvePatternGeometryForSpeed(singleHazPat, 440).hazards[0].width ?? 36, 36);

    const shortStripPat = OBSTACLE_PATTERNS.find((p) => p.id === 'jump-shared-single-into-short');
    assert.equal(resolvePatternGeometryForSpeed(shortStripPat, 440).hazards[1].width, 78);

    const medStripPat = OBSTACLE_PATTERNS.find((p) => p.id === 'jump-shared-medium-strip');
    assert.equal(resolvePatternGeometryForSpeed(medStripPat, 440).hazards[0].width, 162);

    const longBarrierPat = OBSTACLE_PATTERNS.find((p) => p.id === 'switch-blue-long-barrier');
    assert.equal(resolvePatternGeometryForSpeed(longBarrierPat, 440).hazards[0].width, 290);

    // Selected gap patterns scale +8-12% (112 -> 124, 300 -> 330) while unselected gap stays exact
    const scaledGapPat = OBSTACLE_PATTERNS.find((p) => p.id === 'gap-simple-112');
    assert.equal(resolvePatternGeometryForSpeed(scaledGapPat, 440).gaps[0].width, 124);
    const unscaledGapPat = OBSTACLE_PATTERNS.find((p) => p.id === 'gap-twin-104');
    assert.equal(resolvePatternGeometryForSpeed(unscaledGapPat, 440).gaps[0].width, 104);
    assert.equal(SCALED_GAP_PATTERN_IDS.has('gap-simple-112'), true);

    // Already-spawned platforms & hazards must NOT resize when speed changes mid-run
    const mockScene = createMockScene();
    const gGrp = new MockGroup(mockScene);
    const pGrp = new MockGroup(mockScene);
    const hGrp = new MockGroup(mockScene);
    const dmDyn = new DifficultyManager(0);
    const genDyn = new PatternGenerator({
      patterns: [medPlatPat, recoveryRef],
      difficultyManager: dmDyn,
      seed: 12,
    });
    const spawnerDyn = new ObstacleSpawner(
      mockScene,
      genDyn,
      pGrp,
      hGrp,
      'BLUE',
      dmDyn.getScrollSpeed(),
      gGrp
    );
    spawnerDyn.initialize();
    const initialSpawnedWidths = [...pGrp.children].map((p) => p.width);
    assert.ok(initialSpawnedWidths.some((w) => w === 192));
    dmDyn.updateFromDistance(4500);
    spawnerDyn.setScrollSpeed(dmDyn.getScrollSpeed()); // 440 px/s
    spawnerDyn.update(0.016);
    assert.deepEqual(
      [...pGrp.children].slice(0, initialSpawnedWidths.length).map((p) => p.width),
      initialSpawnedWidths,
      'Existing spawned platforms must NOT resize when scroll speed increases'
    );
    spawnerDyn.destroy();
  }

  console.log(
    JSON.stringify(
      {
        milestoneAndContinuityChecks: 'PASS',
        scrollSyncChecks: 'PASS',
        patternProgressionChecks: 'PASS',
        speedFairnessFilteringChecks: 'PASS',
        actualWorldDistanceVs2xScoreDistanceChecks: 'PASS',
        bestScoreAndBuffSafetyChecks: 'PASS',
        speedCacheAndRestartLifecycleChecks: 'PASS',
        phaseSummaries,
        solverReport,
      },
      null,
      2
    )
  );
}
