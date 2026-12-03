import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

function loadTsModule(relPath, cache = {}, extraMocks = {}) {
  const abs = path.resolve(projectRoot, relPath);
  if (cache[abs]) return cache[abs].exports;

  let src = fs.readFileSync(abs, 'utf8');
  src = src.replace(/import\.meta\.env\.DEV/g, 'false');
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
      return extraMocks.phaser ?? phaserMock;
    }
    if (req.startsWith('.')) {
      const target = path.resolve(path.dirname(abs), req + '.ts');
      return loadTsModule(path.relative(projectRoot, target), cache, extraMocks);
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

class MockEmitter {
  constructor() {
    this.map = new Map();
  }
  on(event, fn, ctx) {
    if (!this.map.has(event)) this.map.set(event, []);
    this.map.get(event).push({ fn, ctx, once: false });
    return this;
  }
  once(event, fn, ctx) {
    if (!this.map.has(event)) this.map.set(event, []);
    this.map.get(event).push({ fn, ctx, once: true });
    return this;
  }
  off(event, fn, ctx) {
    if (!this.map.has(event)) return this;
    const filtered = this.map
      .get(event)
      .filter((entry) => entry.fn !== fn || (ctx !== undefined && entry.ctx !== ctx));
    this.map.set(event, filtered);
    return this;
  }
  removeAllListeners(event) {
    if (event) {
      this.map.delete(event);
    } else {
      this.map.clear();
    }
    return this;
  }
  listenerCount(event) {
    return (this.map.get(event) ?? []).length;
  }
  totalListenerCount() {
    let total = 0;
    for (const list of this.map.values()) {
      total += list.length;
    }
    return total;
  }
  emit(event, ...args) {
    const entries = [...(this.map.get(event) ?? [])];
    for (const entry of entries) {
      entry.fn.apply(entry.ctx, args);
      if (entry.once) {
        this.off(event, entry.fn, entry.ctx);
      }
    }
  }
}

class MockBody {
  constructor() {
    this.velocity = { x: 0, y: 0 };
    this.blocked = { down: true, up: false, left: false, right: false };
    this.touching = { down: true, up: false, left: false, right: false };
    this.checkCollision = { none: false, up: true, down: true, left: true, right: true };
    this.enable = true;
    this.moves = true;
  }
  setSize() { return this; }
  setOffset() { return this; }
  setAllowGravity() { return this; }
  setImmovable() { return this; }
  setFriction() { return this; }
  setBounce() { return this; }
  setMaxVelocityY() { return this; }
  setVelocity(x, y = 0) {
    this.velocity.x = x;
    this.velocity.y = y;
    return this;
  }
  updateFromGameObject() {}
}

class MockDisplayObject extends MockEmitter {
  constructor(scene, x = 0, y = 0, width = 32, height = 32) {
    super();
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.visible = true;
    this.interactive = false;
    this.alpha = 1;
    this.active = true;
    this.scaleX = 1;
    this.scaleY = 1;
    this.angle = 0;
    this.rotation = 0;
    this.text = '';
    this.tilePositionX = 0;
    this.children = [];
    this.emitting = false;
  }
  setDepth() { return this; }
  setOrigin() { return this; }
  setScrollFactor() { return this; }
  setVisible(v) { this.visible = v; return this; }
  setAlpha(a) { this.alpha = a; return this; }
  setActive(a) { this.active = a; return this; }
  setScale(sx, sy = sx) { this.scaleX = sx; this.scaleY = sy; return this; }
  setAngle(a) { this.angle = a; return this; }
  setPosition(x, y) { this.x = x; this.y = y; return this; }
  setVelocityX(x) { if (this.body) this.body.velocity.x = x; return this; }
  setVelocityY(y) { if (this.body) this.body.velocity.y = y; return this; }
  setDisplaySize(w, h) { this.width = w; this.height = h; return this; }
  setSize(w, h) { this.width = w; this.height = h; return this; }
  setTint() { return this; }
  clearTint() { return this; }
  setBlendMode() { return this; }
  setTexture(t) { this.textureKey = t; return this; }
  setFillStyle(color, alpha) { this.fillColor = color; this.fillAlpha = alpha; return this; }
  setStrokeStyle(width, color, alpha) { this.strokeWidth = width; this.strokeColor = color; return this; }
  setInteractive() { this.interactive = true; return this; }
  disableInteractive() { this.interactive = false; return this; }
  setText(t) { this.text = t; return this; }
  setColor(c) { this.color = c; return this; }
  setParticleTint() { return this; }
  emitParticleAt() { return this; }
  start() { this.emitting = true; return this; }
  stop() { this.emitting = false; return this; }
  add(items) {
    if (Array.isArray(items)) this.children.push(...items);
    else this.children.push(items);
    return this;
  }
  clear(destroyChildren = false) {
    if (destroyChildren) {
      for (const child of this.children) {
        child?.destroy?.();
      }
    }
    this.children = [];
    return this;
  }
  getChildren() {
    return this.children;
  }
  destroy() {
    this.scene = undefined;
    this.interactive = false;
    this.removeAllListeners();
  }
}

class MockSprite extends MockDisplayObject {
  constructor(scene, x, y, textureKey) {
    super(scene, x, y, 32, 32);
    this.textureKey = textureKey;
    this.body = new MockBody();
  }
}

class MockGroup extends MockDisplayObject {
  constructor(scene) {
    super(scene);
  }
  add(obj) {
    this.children.push(obj);
    return this;
  }
  remove(obj) {
    this.children = this.children.filter((c) => c !== obj);
    return this;
  }
  destroy(destroyChildren = false) {
    if (destroyChildren) {
      for (const c of [...this.children]) c?.destroy?.();
    }
    this.children = [];
    super.destroy();
  }
}

class MockKeyboard extends MockEmitter {
  constructor() {
    super();
    this.capturedKeys = new Set();
    this.addedKeys = new Set();
  }
  addCapture(codes) {
    const arr = Array.isArray(codes) ? codes : [codes];
    for (const c of arr) this.capturedKeys.add(c);
  }
  removeCapture(codes) {
    const arr = Array.isArray(codes) ? codes : [codes];
    for (const c of arr) this.capturedKeys.delete(c);
  }
  addKey(code) {
    const key = { keyCode: code };
    this.addedKeys.add(key);
    return key;
  }
  removeKey(key) {
    this.addedKeys.delete(key);
  }
}

class MockTween {
  constructor(config) {
    this.config = config;
    this.paused = false;
    this.stopped = false;
  }
  pause() { this.paused = true; }
  resume() { this.paused = false; }
  stop() { this.stopped = true; }
}

class MockScene {
  constructor() {
    this.events = new MockEmitter();
    this.keyboard = new MockKeyboard();
    this.pointerEmitter = new MockEmitter();
    this.input = {
      enabled: true,
      keyboard: this.keyboard,
      on: (...args) => this.pointerEmitter.on(...args),
      off: (...args) => this.pointerEmitter.off(...args),
      emit: (...args) => this.pointerEmitter.emit(...args),
      listenerCount: (e) => this.pointerEmitter.listenerCount(e),
    };
    this.time = { now: 0 };
    this.activeTweens = [];
    this.tweens = {
      add: (cfg) => {
        const tw = new MockTween(cfg);
        this.activeTweens.push(tw);
        return tw;
      },
      killAll: () => {
        for (const t of this.activeTweens) t.stop();
        this.activeTweens = [];
      },
    };
    this.cameras = {
      main: {
        scrollX: 0,
        scrollY: 0,
        shakeCalls: 0,
        backgroundColor: { red: 5, green: 10, blue: 22 },
        setBackgroundColor: (c) => { this.cameras.main.bg = c; },
        setScroll: (x, y) => { this.cameras.main.scrollX = x; this.cameras.main.scrollY = y; },
        resetFX: () => {},
        shake: () => { this.cameras.main.shakeCalls += 1; },
      },
    };
    this.physicsWorldPaused = false;
    this.physics = {
      world: {
        pause: () => { this.physicsWorldPaused = true; },
        resume: () => { this.physicsWorldPaused = false; },
      },
      add: {
        existing: (obj) => {
          obj.body = obj.body ?? new MockBody();
          return obj;
        },
        collider: () => ({ destroy() {} }),
        overlap: () => ({ destroy() {} }),
      },
    };
    this.startedScenes = [];
    this.restartedCount = 0;
    this.scene = {
      start: (key) => {
        this.startedScenes.push(key);
        this.events.emit('shutdown');
      },
      restart: () => {
        this.restartedCount += 1;
        this.events.emit('shutdown');
      },
    };
    this.objects = [];
    this.add = {
      existing: (obj) => { this.objects.push(obj); return obj; },
      rectangle: (x, y, w, h) => {
        const obj = new MockDisplayObject(this, x, y, w, h);
        this.objects.push(obj);
        return obj;
      },
      circle: (x, y, r) => {
        const obj = new MockDisplayObject(this, x, y, r * 2, r * 2);
        this.objects.push(obj);
        return obj;
      },
      text: (x, y, text) => {
        const obj = new MockDisplayObject(this, x, y, 80, 20);
        obj.text = text;
        this.objects.push(obj);
        return obj;
      },
      image: (x, y, key) => {
        const obj = new MockDisplayObject(this, x, y, 32, 32);
        obj.textureKey = key;
        this.objects.push(obj);
        return obj;
      },
      sprite: (x, y, key) => {
        const obj = new MockSprite(this, x, y, key);
        this.objects.push(obj);
        return obj;
      },
      zone: (x, y, w, h) => {
        const obj = new MockDisplayObject(this, x, y, w, h);
        this.objects.push(obj);
        return obj;
      },
      tileSprite: (x, y, w, h, key) => {
        const obj = new MockDisplayObject(this, x, y, w, h);
        obj.textureKey = key;
        this.objects.push(obj);
        return obj;
      },
      container: (x, y) => {
        const obj = new MockDisplayObject(this, x, y, 0, 0);
        this.objects.push(obj);
        return obj;
      },
      group: () => {
        const obj = new MockGroup(this);
        this.objects.push(obj);
        return obj;
      },
      particles: (x, y) => {
        const obj = new MockDisplayObject(this, x, y, 8, 8);
        this.objects.push(obj);
        return obj;
      },
    };
  }
}

class MockPhaserSceneBase {
  constructor(_cfg) {}
}

const phaserMock = {
  Scene: MockPhaserSceneBase,
  AUTO: 'AUTO',
  Scale: { FIT: 'FIT', CENTER_BOTH: 'CENTER_BOTH' },
  BlendModes: { ADD: 'ADD' },
  Scenes: { Events: { SHUTDOWN: 'shutdown' } },
  Math: {
    Clamp: (v, min, max) => Math.max(min, Math.min(max, v)),
    Linear: (a, b, t) => a + (b - a) * t,
  },
  Display: {
    Color: Object.assign(
      function Color(r, g, b) {
        return { r, g, b, red: r, green: g, blue: b };
      },
      {
        ValueToColor: () => ({ r: 10, g: 20, b: 40, red: 10, green: 20, blue: 40 }),
        Interpolate: {
          ColorWithColor: () => ({ r: 10, g: 20, b: 40 }),
        },
        GetColor: (r, g, b) => (r << 16) + (g << 8) + b,
      }
    ),
  },
  Physics: {
    Arcade: {
      Sprite: MockSprite,
    },
  },
  GameObjects: {
    TileSprite: MockDisplayObject,
    Rectangle: MockDisplayObject,
    Container: MockDisplayObject,
  },
  Input: {
    Keyboard: {
      KeyCodes: {
        SPACE: 32,
        ENTER: 13,
        SHIFT: 16,
        E: 69,
        R: 82,
        X: 88,
        ESC: 27,
        P: 80,
      },
    },
  },
};

function attachSceneMockMethods(sceneInstance, mockHarness) {
  sceneInstance.events = mockHarness.events;
  sceneInstance.input = mockHarness.input;
  sceneInstance.time = mockHarness.time;
  sceneInstance.tweens = mockHarness.tweens;
  sceneInstance.cameras = mockHarness.cameras;
  sceneInstance.physics = mockHarness.physics;
  sceneInstance.scene = mockHarness.scene;
  sceneInstance.add = mockHarness.add;
}

const cache = {};
const { SCENE_KEYS, STORAGE_KEYS, WORLD_CONFIG } = loadTsModule(
  'src/config/constants.ts',
  cache
);
const { SettingsManager, DEFAULT_GAME_SETTINGS } = loadTsModule(
  'src/systems/SettingsManager.ts',
  cache
);
const { SettingsOverlay } = loadTsModule('src/ui/SettingsOverlay.ts', cache);
const { PauseOverlay } = loadTsModule('src/ui/PauseOverlay.ts', cache);
const { GameOverOverlay, formatRunDuration } = loadTsModule(
  'src/ui/GameOverOverlay.ts',
  cache
);
const { MenuScene } = loadTsModule('src/scenes/MenuScene.ts', cache);
const { BootScene } = loadTsModule('src/scenes/BootScene.ts', cache);
const { GameScene } = loadTsModule('src/scenes/GameScene.ts', cache);

// 1. Constants, BootScene & scene registry hygiene
assert.equal(SCENE_KEYS.MENU, 'MenuScene');
assert.equal(STORAGE_KEYS.SETTINGS, 'shift_settings');
{
  const bootSrc = fs.readFileSync(path.join(projectRoot, 'src/scenes/BootScene.ts'), 'utf8');
  assert.ok(bootSrc.includes('SCENE_KEYS.MENU'), 'BootScene must transition to SCENE_KEYS.MENU');
  const gameConfigSrc = fs.readFileSync(
    path.join(projectRoot, 'src/config/gameConfig.ts'),
    'utf8'
  );
  assert.ok(
    gameConfigSrc.includes('BootScene, MenuScene, GameScene'),
    'gameConfig must register BootScene, MenuScene, GameScene in order'
  );
  const menuSrc = fs.readFileSync(path.join(projectRoot, 'src/scenes/MenuScene.ts'), 'utf8');
  assert.ok(
    !menuSrc.includes('ObstacleSpawner') &&
      !menuSrc.includes('TestingMode') &&
      !menuSrc.includes('Player'),
    'MenuScene must not instantiate gameplay or dev testing entities'
  );
  const gameSceneSrc = fs.readFileSync(
    path.join(projectRoot, 'src/scenes/GameScene.ts'),
    'utf8'
  );
  assert.ok(
    gameSceneSrc.includes('if (import.meta.env.DEV)'),
    'TestingMode must stay gated under import.meta.env.DEV in GameScene'
  );
}

// 2. SettingsManager persistence, corruption fallback, toggle updates, no audio settings
{
  const missingStorage = new MemoryStorage();
  const s1 = new SettingsManager(missingStorage);
  assert.deepEqual(s1.getSettings(), DEFAULT_GAME_SETTINGS);
  assert.equal('audio' in s1.getSettings(), false);
  assert.equal('sound' in s1.getSettings(), false);
  assert.equal('music' in s1.getSettings(), false);

  s1.setSetting('screenShake', false);
  s1.toggleSetting('backgroundEffects');
  assert.equal(s1.isScreenShakeEnabled(), false);
  assert.equal(s1.isParticleEffectsEnabled(), true);
  assert.equal(s1.isBackgroundEffectsEnabled(), false);

  const persistedRaw = missingStorage.getItem(STORAGE_KEYS.SETTINGS);
  assert.ok(typeof persistedRaw === 'string' && persistedRaw.length > 0);
  const sReload = new SettingsManager(missingStorage);
  assert.deepEqual(sReload.getSettings(), {
    screenShake: false,
    particleEffects: true,
    backgroundEffects: false,
  });

  // Malformed / invalid JSON fallbacks
  for (const corrupt of ['{not valid json', 'null', '[]', '"str"', '123']) {
    const corruptStorage = new MemoryStorage({ [STORAGE_KEYS.SETTINGS]: corrupt });
    const manager = new SettingsManager(corruptStorage);
    assert.deepEqual(manager.getSettings(), DEFAULT_GAME_SETTINGS);
  }

  // Partial invalid fields preserve valid booleans and fall back invalid fields
  const partialStorage = new MemoryStorage({
    [STORAGE_KEYS.SETTINGS]: JSON.stringify({
      screenShake: false,
      particleEffects: 'nope',
      backgroundEffects: 42,
    }),
  });
  const partialManager = new SettingsManager(partialStorage);
  assert.deepEqual(partialManager.getSettings(), {
    screenShake: false,
    particleEffects: true,
    backgroundEffects: true,
  });
}

// 3. SettingsOverlay & PauseOverlay & GameOverOverlay interactive & listener lifecycle
{
  const scene = new MockScene();
  const storage = new MemoryStorage();
  const settings = new SettingsManager(storage);
  let closeCount = 0;
  const settingsOverlay = new SettingsOverlay(scene, settings, () => {
    closeCount += 1;
  });

  assert.equal(settingsOverlay.isOpen(), false);
  settingsOverlay.show();
  assert.equal(settingsOverlay.isOpen(), true);

  // Toggle screenShake row via pointerdown + pointerup
  const shakeRow = settingsOverlay.rows[0];
  assert.equal(shakeRow.bg.interactive, true);
  shakeRow.bg.emit('pointerdown');
  shakeRow.bg.emit('pointerup');
  assert.equal(settings.isScreenShakeEnabled(), false);

  // Scene pointerup fallback on close button
  settingsOverlay.closeButtonBg.emit('pointerdown');
  scene.input.emit('pointerup', {
    x: settingsOverlay.closeButtonBg.x,
    y: settingsOverlay.closeButtonBg.y,
  });
  assert.equal(closeCount, 1);

  settingsOverlay.hide();
  assert.equal(shakeRow.bg.interactive, false);
  settingsOverlay.destroy();
  assert.equal(scene.input.listenerCount('pointerup'), 0);
}

{
  const scene = new MockScene();
  let resumes = 0;
  let restarts = 0;
  let menus = 0;
  const pauseOverlay = new PauseOverlay(scene, {
    onResume: () => { resumes += 1; },
    onRestart: () => { restarts += 1; },
    onMainMenu: () => { menus += 1; },
  });

  pauseOverlay.show();
  assert.equal(pauseOverlay.isVisible(), true);
  pauseOverlay.buttons[0].bg.emit('pointerdown');
  pauseOverlay.buttons[0].bg.emit('pointerup');
  // Second click without re-show is ignored by single-fire guard
  pauseOverlay.buttons[0].bg.emit('pointerup');
  assert.equal(resumes, 1);

  pauseOverlay.show();
  pauseOverlay.buttons[2].bg.emit('pointerdown');
  scene.input.emit('pointerup', {
    x: pauseOverlay.buttons[2].bg.x,
    y: pauseOverlay.buttons[2].bg.y,
  });
  assert.equal(menus, 1);
  assert.equal(restarts, 0);

  pauseOverlay.hide();
  assert.equal(pauseOverlay.isVisible(), false);
  pauseOverlay.destroy();
  assert.equal(scene.input.listenerCount('pointerup'), 0);
}

{
  assert.equal(formatRunDuration(0), '00:00');
  assert.equal(formatRunDuration(65_900), '01:05');

  const scene = new MockScene();
  let retries = 0;
  let menuClicks = 0;
  const gameOver = new GameOverOverlay(
    scene,
    () => { retries += 1; },
    () => { menuClicks += 1; }
  );

  gameOver.show(
    { finalDistance: 512, bestDistance: 512, isNewRecord: true },
    { durationMs: 82_000, peakSpeed: 375, phase: 'BUILDING', heartsRemaining: 2 }
  );
  assert.equal(gameOver.restartButtonText.text, 'RETRY');
  assert.equal(gameOver.durationValueText.text, '01:22');
  assert.equal(gameOver.speedValueText.text, '375 px/s');
  assert.equal(gameOver.phaseValueText.text, 'BUILDING');
  assert.equal(gameOver.heartsValueText.text, '2');

  gameOver.mainMenuButtonBg.emit('pointerdown');
  gameOver.mainMenuButtonBg.emit('pointerup');
  assert.equal(menuClicks, 1);
  assert.equal(retries, 0);

  gameOver.hide();
  assert.equal(gameOver.restartButtonBg.interactive, false);
  assert.equal(gameOver.mainMenuButtonBg.interactive, false);
  gameOver.destroy();
  assert.equal(scene.input.listenerCount('pointerup'), 0);
}

// 4. MenuScene initialization, settings immediate background effect, Play start, repeated shutdowns
{
  const memStorage = new MemoryStorage({
    [STORAGE_KEYS.BEST_DISTANCE]: '321',
  });
  const globalWindowListeners = new Map();
  const globalDocListeners = new Map();
  globalThis.window = {
    localStorage: memStorage,
    addEventListener: (ev, fn) => {
      if (!globalWindowListeners.has(ev)) globalWindowListeners.set(ev, new Set());
      globalWindowListeners.get(ev).add(fn);
    },
    removeEventListener: (ev, fn) => {
      globalWindowListeners.get(ev)?.delete(fn);
    },
  };
  globalThis.document = {
    hidden: false,
    addEventListener: (ev, fn) => {
      if (!globalDocListeners.has(ev)) globalDocListeners.set(ev, new Set());
      globalDocListeners.get(ev).add(fn);
    },
    removeEventListener: (ev, fn) => {
      globalDocListeners.get(ev)?.delete(fn);
    },
  };

  for (let cycle = 0; cycle < 10; cycle += 1) {
    const mock = new MockScene();
    const menuScene = new MenuScene();
    attachSceneMockMethods(menuScene, mock);
    menuScene.create();

    assert.ok(
      mock.objects.some((obj) => obj.text === 'BEST DISTANCE: 321 m'),
      'MenuScene should display stored best distance'
    );
    assert.equal(menuScene.farGrid.visible, true);

    // Open Settings, toggle backgroundEffects OFF -> farGrid hides immediately
    menuScene.settingsButtonBg.emit('pointerdown');
    menuScene.settingsButtonBg.emit('pointerup');
    assert.equal(menuScene.settingsOverlay.isOpen(), true);
    assert.equal(menuScene.playButtonBg.interactive, false);

    // Space does NOT start game while Settings is open
    mock.keyboard.emit('keydown-SPACE', { repeat: false });
    assert.equal(mock.startedScenes.length, 0);

    menuScene.settingsManager.setSetting('backgroundEffects', false);
    assert.equal(menuScene.farGrid.visible, false);
    assert.equal(menuScene.midSilhouettes.visible, false);

    // ESC closes Settings overlay
    mock.keyboard.emit('keydown-ESC', { repeat: false });
    assert.equal(menuScene.settingsOverlay.isOpen(), false);
    assert.equal(menuScene.playButtonBg.interactive, true);

    // Restore bg setting for next cycle cleanly
    menuScene.settingsManager.setSetting('backgroundEffects', true);

    // Click PLAY starts GameScene & triggers SHUTDOWN cleanup
    menuScene.playButtonBg.emit('pointerdown');
    menuScene.playButtonBg.emit('pointerup');
    assert.deepEqual(mock.startedScenes, [SCENE_KEYS.GAME]);

    assert.equal(mock.keyboard.totalListenerCount(), 0);
    assert.equal(mock.keyboard.capturedKeys.size, 0);
    assert.equal(mock.keyboard.addedKeys.size, 0);
    assert.equal(mock.input.listenerCount('pointerup'), 0);
  }
}

// 5. GameScene full Day 7 flow: pause/resume freeze invariant, focus blur auto-pause,
//    no pause in REVIVAL_PROMPT/GAME_OVER, restart & main menu return, 12+ clean cycles
{
  const memStorage = new MemoryStorage({
    [STORAGE_KEYS.BEST_DISTANCE]: '150',
  });
  const globalWindowListeners = new Map();
  const globalDocListeners = new Map();
  const emitWindowEvent = (ev) => {
    for (const fn of [...(globalWindowListeners.get(ev) ?? [])]) fn();
  };
  const emitDocEvent = (ev) => {
    for (const fn of [...(globalDocListeners.get(ev) ?? [])]) fn();
  };
  globalThis.window = {
    localStorage: memStorage,
    addEventListener: (ev, fn) => {
      if (!globalWindowListeners.has(ev)) globalWindowListeners.set(ev, new Set());
      globalWindowListeners.get(ev).add(fn);
    },
    removeEventListener: (ev, fn) => {
      globalWindowListeners.get(ev)?.delete(fn);
    },
  };
  globalThis.document = {
    hidden: false,
    addEventListener: (ev, fn) => {
      if (!globalDocListeners.has(ev)) globalDocListeners.set(ev, new Set());
      globalDocListeners.get(ev).add(fn);
    },
    removeEventListener: (ev, fn) => {
      globalDocListeners.get(ev)?.delete(fn);
    },
  };

  // Detailed pause/freeze verification on a fresh run
  {
    const mock = new MockScene();
    const gs = new GameScene();
    attachSceneMockMethods(gs, mock);
    gs.create();

    assert.equal(gs.runState, 'PLAYING');
    // Step 60 frames (~1s) with active Invincibility and 2X? First give Invincibility buff!
    gs.buffManager.applyCollectible('INVINCIBILITY');
    gs.syncGapProtectionSupport();
    assert.equal(gs.gapProtectionZone.body.enable, true);

    for (let i = 0; i < 60; i += 1) {
      mock.time.now += 16.6667;
      gs.update(mock.time.now, 16.6667);
    }

    const frozenDistMetres = gs.scoreManager.getDistanceMetres();
    const frozenWorldMetres = gs.scoreManager.getActualWorldDistanceMetres();
    const frozenElapsedMs = gs.runElapsedMs;
    const frozenSpeed = gs.difficultyManager.getScrollSpeed();
    const frozenInvMs = gs.buffManager.getInvincibilityRemainingMs();
    assert.ok(frozenElapsedMs > 900 && frozenElapsedMs < 1100);
    assert.ok(frozenWorldMetres >= 3);
    assert.ok(frozenInvMs > 4500 && frozenInvMs < 5500);

    // Pause via ESC
    mock.keyboard.emit('keydown-ESC', { repeat: false });
    assert.equal(gs.runState, 'PAUSED');
    assert.equal(mock.physicsWorldPaused, true);
    assert.equal(gs.pauseOverlay.isVisible(), true);
    assert.equal(gs.player.paused, true);

    // Dimension switch and jump must do nothing while paused
    const dimBeforePause = gs.dimensionManager.getActiveDimension();
    mock.keyboard.emit('keydown-SHIFT', { repeat: false });
    mock.keyboard.emit('keydown-SPACE', { repeat: false });
    assert.equal(gs.dimensionManager.getActiveDimension(), dimBeforePause);

    // Simulate 120 frames (2 full seconds) while PAUSED -> zero progression / timer drift
    for (let i = 0; i < 120; i += 1) {
      mock.time.now += 16.6667;
      gs.update(mock.time.now, 16.6667);
    }
    assert.equal(gs.scoreManager.getDistanceMetres(), frozenDistMetres);
    assert.equal(gs.scoreManager.getActualWorldDistanceMetres(), frozenWorldMetres);
    assert.equal(gs.runElapsedMs, frozenElapsedMs);
    assert.equal(gs.difficultyManager.getScrollSpeed(), frozenSpeed);
    assert.equal(gs.buffManager.getInvincibilityRemainingMs(), frozenInvMs);

    // Resume via P key
    mock.keyboard.emit('keydown-P', { repeat: false });
    assert.equal(gs.runState, 'PLAYING');
    assert.equal(mock.physicsWorldPaused, false);
    assert.equal(gs.pauseOverlay.isVisible(), false);
    assert.equal(gs.player.paused, false);
    assert.equal(gs.gapProtectionZone.body.enable, true);

    // Window blur auto-pauses; document hidden=false regain does NOT auto-resume
    emitWindowEvent('blur');
    assert.equal(gs.runState, 'PAUSED');
    globalThis.document.hidden = false;
    emitDocEvent('visibilitychange');
    assert.equal(gs.runState, 'PAUSED', 'Must never auto-resume on focus regain');

    // Resume via HUD pause overlay, test Settings live application on particles & screenShake
    gs.pauseOverlay.buttons[0].bg.emit('pointerdown');
    gs.pauseOverlay.buttons[0].bg.emit('pointerup');
    assert.equal(gs.runState, 'PLAYING');

    gs.settingsManager.setSetting('screenShake', false);
    gs.settingsManager.setSetting('particleEffects', false);
    gs.settingsManager.setSetting('backgroundEffects', false);
    assert.equal(gs.farGrid.visible, false);
    assert.equal(gs.player.particlesEnabled, false);
    gs.shakeCamera(150, 0.01);
    assert.equal(mock.cameras.main.shakeCalls, 0);

    // Re-enable screenShake and verify shake triggers
    gs.settingsManager.setSetting('screenShake', true);
    gs.shakeCamera(150, 0.01);
    assert.equal(mock.cameras.main.shakeCalls, 1);

    // Trigger Main Menu from Pause discards abandoned run without committing GameOver record
    mock.keyboard.emit('keydown-ESC', { repeat: false });
    assert.equal(gs.runState, 'PAUSED');
    gs.pauseOverlay.buttons[2].bg.emit('pointerdown');
    gs.pauseOverlay.buttons[2].bg.emit('pointerup');
    assert.deepEqual(mock.startedScenes, [SCENE_KEYS.MENU]);
    assert.equal(mock.physicsWorldPaused, false);
    assert.equal(memStorage.getItem(STORAGE_KEYS.BEST_DISTANCE), '150');
  }

  // Test REVIVAL_PROMPT & GAME_OVER pause guards + Game Over UI actions
  {
    const mock = new MockScene();
    const gs = new GameScene();
    attachSceneMockMethods(gs, mock);
    gs.create();

    gs.heartInventory.addHeart();
    mock.time.now = 1000;
    gs.handleFatalTrigger();
    assert.equal(gs.runState, 'REVIVAL_PROMPT');

    // Pressing P must NOT pause during REVIVAL_PROMPT
    mock.keyboard.emit('keydown-P', { repeat: false });
    assert.equal(gs.runState, 'REVIVAL_PROMPT');
    assert.equal(gs.pauseOverlay.isVisible(), false);

    // Pressing ESC after delay ends run into GAME_OVER (day 3/4 behavior preserved)
    mock.time.now += 500;
    mock.keyboard.emit('keydown-ESC', { repeat: false });
    assert.equal(gs.runState, 'GAME_OVER');

    // Pressing P or ESC in GAME_OVER does NOT pause
    mock.keyboard.emit('keydown-P', { repeat: false });
    mock.keyboard.emit('keydown-ESC', { repeat: false });
    assert.equal(gs.runState, 'GAME_OVER');
    assert.equal(gs.pauseOverlay.isVisible(), false);

    // Clicking RETRY triggers clean restart
    gs.gameOverOverlay.restartButtonBg.emit('pointerdown');
    gs.gameOverOverlay.restartButtonBg.emit('pointerup');
    assert.equal(mock.restartedCount, 1);
  }

  // Test 12 full GameScene lifecycles (Pause -> Restart, Game Over -> Menu) with 0 listener leaks
  for (let cycle = 0; cycle < 12; cycle += 1) {
    const mock = new MockScene();
    const gs = new GameScene();
    attachSceneMockMethods(gs, mock);
    gs.create();

    if (cycle % 2 === 0) {
      mock.keyboard.emit('keydown-P', { repeat: false });
      assert.equal(gs.runState, 'PAUSED');
      gs.pauseOverlay.buttons[1].bg.emit('pointerdown');
      gs.pauseOverlay.buttons[1].bg.emit('pointerup');
      assert.equal(mock.restartedCount, 1);
    } else {
      gs.enterGameOver();
      assert.equal(gs.runState, 'GAME_OVER');
      gs.gameOverOverlay.mainMenuButtonBg.emit('pointerdown');
      gs.gameOverOverlay.mainMenuButtonBg.emit('pointerup');
      assert.deepEqual(mock.startedScenes, [SCENE_KEYS.MENU]);
    }

    assert.equal(mock.keyboard.totalListenerCount(), 0);
    assert.equal(mock.keyboard.capturedKeys.size, 0);
    assert.equal(mock.keyboard.addedKeys.size, 0);
    assert.equal(mock.input.listenerCount('pointerup'), 0);
    assert.equal((globalWindowListeners.get('blur') ?? new Set()).size, 0);
    assert.equal((globalDocListeners.get('visibilitychange') ?? new Set()).size, 0);
  }
}

console.log(
  'Day 7 validation passed: MenuScene, SettingsManager/Overlay, PauseOverlay freeze/resume/focus-loss, GameOver stats/Retry/MainMenu, and 12 clean restart/menu cycles verified.'
);
