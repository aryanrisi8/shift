import Phaser from 'phaser';
import {
  COLLECTIBLE_CONFIG,
  COLORS,
  DIMENSION_CONFIG,
  DIMENSION_PALETTES,
  PLAYER_CONFIG,
  SCENE_KEYS,
  TEXTURE_KEYS,
  WORLD_CONFIG,
} from '../config/constants';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: SCENE_KEYS.BOOT });
  }

  public create(): void {
    this.createPlayerTexture();
    this.createPlayerGlowTexture();
    this.createGroundTextures();
    this.createFarGridTextures();
    this.createMidSilhouetteTextures();
    this.createPlatformTextures();
    this.createHazardTextures();
    this.createCollectibleTextures();
    this.createPlayerAuraTextures();
    this.createParticleTexture();

    this.scene.start(SCENE_KEYS.MENU);
  }

  private createPlayerTexture(): void {
    const size = PLAYER_CONFIG.WIDTH;
    const gfx = this.make.graphics({ x: 0, y: 0 }, false);

    // Dark geometric cube body with sharp electric cyan border
    gfx.fillStyle(COLORS.PLAYER_FILL, 1);
    gfx.fillRoundedRect(1, 1, size - 2, size - 2, 4);

    gfx.lineStyle(2, COLORS.PLAYER_BORDER, 1);
    gfx.strokeRoundedRect(1, 1, size - 2, size - 2, 4);

    // Inner diamond core
    const cx = size / 2;
    const cy = size / 2;
    const r = 8;

    gfx.fillStyle(COLORS.PLAYER_CORE, 0.3);
    gfx.beginPath();
    gfx.moveTo(cx, cy - r);
    gfx.lineTo(cx + r, cy);
    gfx.lineTo(cx, cy + r);
    gfx.lineTo(cx - r, cy);
    gfx.closePath();
    gfx.fillPath();

    gfx.lineStyle(1.5, COLORS.PLAYER_CORE, 0.95);
    gfx.strokePath();

    // Forward-facing bright core accent
    gfx.fillStyle(COLORS.PLAYER_HIGHLIGHT, 1);
    gfx.fillRect(cx + 1, cy - 2, 4, 4);

    gfx.generateTexture(TEXTURE_KEYS.PLAYER, size, size);
    gfx.destroy();
  }

  private createPlayerGlowTexture(): void {
    const size = 64;
    const center = size / 2;
    const gfx = this.make.graphics({ x: 0, y: 0 }, false);

    // White radial halo so setTint() shifts cleanly between BLUE and ORANGE
    gfx.fillStyle(0xffffff, 0.08);
    gfx.fillCircle(center, center, 30);

    gfx.fillStyle(0xffffff, 0.14);
    gfx.fillCircle(center, center, 22);

    gfx.fillStyle(0xffffff, 0.18);
    gfx.fillCircle(center, center, 14);

    gfx.generateTexture(TEXTURE_KEYS.PLAYER_GLOW, size, size);
    gfx.destroy();
  }

  private createGroundTextures(): void {
    this.createBlueGroundTexture();
    this.createOrangeGroundTexture();
  }

  private createBlueGroundTexture(): void {
    const width = WORLD_CONFIG.GROUND_TILE_WIDTH;
    const height = WORLD_CONFIG.GROUND_HEIGHT;
    const palette = DIMENSION_PALETTES.BLUE;
    const gfx = this.make.graphics({ x: 0, y: 0 }, false);

    gfx.fillStyle(palette.groundFill, 1);
    gfx.fillRect(0, 0, width, height);

    // Orthogonal geometric sub-grid for BLUE
    gfx.lineStyle(1, palette.groundSubgrid, 0.85);
    gfx.strokeRect(0, 16, width, 32);
    gfx.beginPath();
    gfx.moveTo(0, 48);
    gfx.lineTo(width, 48);
    gfx.moveTo(width / 2, 16);
    gfx.lineTo(width / 2, height);
    gfx.moveTo(0, height);
    gfx.lineTo(width, 48);
    gfx.strokePath();

    gfx.fillStyle(palette.groundGlow, 0.2);
    gfx.fillRect(0, 3, width, 7);

    gfx.fillStyle(palette.groundEdge, 1);
    gfx.fillRect(0, 0, width, 3);

    gfx.fillStyle(COLORS.PLAYER_HIGHLIGHT, 0.75);
    gfx.fillRect(8, 0, 10, 2);

    gfx.generateTexture(TEXTURE_KEYS.GROUND_TILE, width, height);
    gfx.destroy();
  }

  private createOrangeGroundTexture(): void {
    const width = WORLD_CONFIG.GROUND_TILE_WIDTH;
    const height = WORLD_CONFIG.GROUND_HEIGHT;
    const palette = DIMENSION_PALETTES.ORANGE;
    const gfx = this.make.graphics({ x: 0, y: 0 }, false);

    gfx.fillStyle(palette.groundFill, 1);
    gfx.fillRect(0, 0, width, height);

    // Diagonal chevron truss sub-grid for ORANGE
    gfx.lineStyle(1, palette.groundSubgrid, 0.9);
    gfx.beginPath();
    gfx.moveTo(0, 18);
    gfx.lineTo(width, 18);
    gfx.moveTo(0, 52);
    gfx.lineTo(width, 52);
    gfx.moveTo(0, 18);
    gfx.lineTo(width / 2, 52);
    gfx.lineTo(width, 18);
    gfx.moveTo(0, 52);
    gfx.lineTo(width / 2, height);
    gfx.lineTo(width, 52);
    gfx.strokePath();

    gfx.fillStyle(palette.groundGlow, 0.24);
    gfx.fillRect(0, 3, width, 7);

    gfx.fillStyle(palette.groundEdge, 1);
    gfx.fillRect(0, 0, width, 3);

    // Paired short ticks for distinct ORANGE cadence
    gfx.fillStyle(0xffe0b2, 0.85);
    gfx.fillRect(6, 0, 6, 2);
    gfx.fillRect(22, 0, 6, 2);

    gfx.generateTexture(TEXTURE_KEYS.GROUND_TILE_ORANGE, width, height);
    gfx.destroy();
  }

  private createFarGridTextures(): void {
    // BLUE: Orthogonal grid
    const size = 128;
    const blueGfx = this.make.graphics({ x: 0, y: 0 }, false);
    blueGfx.lineStyle(1, DIMENSION_PALETTES.BLUE.grid, 0.45);
    blueGfx.beginPath();
    blueGfx.moveTo(0, 0);
    blueGfx.lineTo(size, 0);
    blueGfx.moveTo(0, 64);
    blueGfx.lineTo(size, 64);
    blueGfx.moveTo(0, 0);
    blueGfx.lineTo(0, size);
    blueGfx.moveTo(64, 0);
    blueGfx.lineTo(64, size);
    blueGfx.strokePath();
    blueGfx.generateTexture(TEXTURE_KEYS.BG_FAR_GRID, size, size);
    blueGfx.destroy();

    // ORANGE: Diagonal diamond grid
    const orangeGfx = this.make.graphics({ x: 0, y: 0 }, false);
    orangeGfx.lineStyle(1, DIMENSION_PALETTES.ORANGE.grid, 0.48);
    orangeGfx.beginPath();
    orangeGfx.moveTo(0, 64);
    orangeGfx.lineTo(64, 0);
    orangeGfx.lineTo(128, 64);
    orangeGfx.lineTo(64, 128);
    orangeGfx.closePath();
    orangeGfx.moveTo(0, 0);
    orangeGfx.lineTo(128, 128);
    orangeGfx.moveTo(128, 0);
    orangeGfx.lineTo(0, 128);
    orangeGfx.strokePath();
    orangeGfx.generateTexture(TEXTURE_KEYS.BG_FAR_GRID_ORANGE, size, size);
    orangeGfx.destroy();
  }

  private createMidSilhouetteTextures(): void {
    const width = 256;
    const height = 160;

    // BLUE: Flat-topped vertical monoliths
    const blueGfx = this.make.graphics({ x: 0, y: 0 }, false);
    const blueBlocks = [
      { x: 12, w: 38, h: 92 },
      { x: 64, w: 26, h: 58 },
      { x: 108, w: 54, h: 128 },
      { x: 180, w: 30, h: 74 },
      { x: 222, w: 22, h: 48 },
    ];
    for (const block of blueBlocks) {
      const y = height - block.h;
      blueGfx.fillStyle(DIMENSION_PALETTES.BLUE.pillar, 0.9);
      blueGfx.fillRect(block.x, y, block.w, block.h);
      blueGfx.fillStyle(DIMENSION_PALETTES.BLUE.pillarAccent, 0.75);
      blueGfx.fillRect(block.x, y, block.w, 2);
    }
    blueGfx.generateTexture(TEXTURE_KEYS.BG_MID_SILHOUETTE, width, height);
    blueGfx.destroy();

    // ORANGE: Stepped / angled industrial spires
    const orangeGfx = this.make.graphics({ x: 0, y: 0 }, false);
    const orangeSpires = [
      { x: 10, w: 46, h: 86 },
      { x: 76, w: 36, h: 112 },
      { x: 132, w: 48, h: 72 },
      { x: 196, w: 42, h: 124 },
    ];
    for (const spire of orangeSpires) {
      const topY = height - spire.h;
      orangeGfx.fillStyle(DIMENSION_PALETTES.ORANGE.pillar, 0.92);
      orangeGfx.beginPath();
      orangeGfx.moveTo(spire.x, height);
      orangeGfx.lineTo(spire.x, topY + 14);
      orangeGfx.lineTo(spire.x + spire.w / 2, topY);
      orangeGfx.lineTo(spire.x + spire.w, topY + 14);
      orangeGfx.lineTo(spire.x + spire.w, height);
      orangeGfx.closePath();
      orangeGfx.fillPath();

      orangeGfx.lineStyle(1.5, DIMENSION_PALETTES.ORANGE.pillarAccent, 0.8);
      orangeGfx.beginPath();
      orangeGfx.moveTo(spire.x, topY + 14);
      orangeGfx.lineTo(spire.x + spire.w / 2, topY);
      orangeGfx.lineTo(spire.x + spire.w, topY + 14);
      orangeGfx.strokePath();
    }
    orangeGfx.generateTexture(TEXTURE_KEYS.BG_MID_SILHOUETTE_ORANGE, width, height);
    orangeGfx.destroy();
  }

  private createPlatformTextures(): void {
    const w = DIMENSION_CONFIG.PLATFORM_TILE_WIDTH;
    const h = DIMENSION_CONFIG.PLATFORM_HEIGHT;

    // BLUE ACTIVE: solid dark-blue platform with vertical circuit ticks
    const blueActive = this.make.graphics({ x: 0, y: 0 }, false);
    const bluePal = DIMENSION_PALETTES.BLUE;
    blueActive.fillStyle(bluePal.platformFill, 1);
    blueActive.fillRect(0, 0, w, h);
    blueActive.lineStyle(1, bluePal.platformInner, 0.35);
    blueActive.strokeRect(0, 4, w, h - 6);
    blueActive.fillStyle(bluePal.platformInner, 0.5);
    blueActive.fillRect(6, 7, 2, h - 10);
    blueActive.fillRect(22, 7, 2, h - 10);
    blueActive.fillStyle(bluePal.platformEdge, 1);
    blueActive.fillRect(0, 0, w, 3);
    blueActive.fillRect(0, h - 2, w, 2);
    blueActive.generateTexture(TEXTURE_KEYS.PLATFORM_BLUE_ACTIVE, w, h);
    blueActive.destroy();

    // BLUE INACTIVE: hollow dashed outline
    const blueInactive = this.make.graphics({ x: 0, y: 0 }, false);
    blueInactive.lineStyle(1.5, bluePal.platformEdge, 0.9);
    blueInactive.fillStyle(bluePal.platformEdge, 0.9);
    blueInactive.fillRect(2, 0, 10, 2);
    blueInactive.fillRect(18, 0, 10, 2);
    blueInactive.fillRect(2, h - 2, 10, 2);
    blueInactive.fillRect(18, h - 2, 10, 2);
    blueInactive.fillStyle(bluePal.platformInner, 0.5);
    blueInactive.fillRect(15, 6, 2, 8);
    blueInactive.generateTexture(TEXTURE_KEYS.PLATFORM_BLUE_INACTIVE, w, h);
    blueInactive.destroy();

    // ORANGE ACTIVE: solid warm-umber platform with diagonal chevron ribs
    const orangeActive = this.make.graphics({ x: 0, y: 0 }, false);
    const orangePal = DIMENSION_PALETTES.ORANGE;
    orangeActive.fillStyle(orangePal.platformFill, 1);
    orangeActive.fillRect(0, 0, w, h);
    orangeActive.lineStyle(1.5, orangePal.platformInner, 0.5);
    orangeActive.beginPath();
    orangeActive.moveTo(2, h - 3);
    orangeActive.lineTo(10, 5);
    orangeActive.moveTo(16, h - 3);
    orangeActive.lineTo(24, 5);
    orangeActive.strokePath();
    orangeActive.fillStyle(orangePal.platformEdge, 1);
    orangeActive.fillRect(0, 0, w, 3);
    orangeActive.fillRect(0, h - 2, w, 2);
    orangeActive.generateTexture(TEXTURE_KEYS.PLATFORM_ORANGE_ACTIVE, w, h);
    orangeActive.destroy();

    // ORANGE INACTIVE: hollow dotted/diagonal outline
    const orangeInactive = this.make.graphics({ x: 0, y: 0 }, false);
    orangeInactive.fillStyle(orangePal.platformEdge, 0.9);
    orangeInactive.fillRect(1, 0, 7, 2);
    orangeInactive.fillRect(12, 0, 7, 2);
    orangeInactive.fillRect(23, 0, 7, 2);
    orangeInactive.fillRect(1, h - 2, 7, 2);
    orangeInactive.fillRect(12, h - 2, 7, 2);
    orangeInactive.fillRect(23, h - 2, 7, 2);
    orangeInactive.lineStyle(1.5, orangePal.platformInner, 0.55);
    orangeInactive.beginPath();
    orangeInactive.moveTo(6, h - 4);
    orangeInactive.lineTo(14, 4);
    orangeInactive.moveTo(20, h - 4);
    orangeInactive.lineTo(28, 4);
    orangeInactive.strokePath();
    orangeInactive.generateTexture(TEXTURE_KEYS.PLATFORM_ORANGE_INACTIVE, w, h);
    orangeInactive.destroy();
  }

  private createHazardTextures(): void {
    const w = DIMENSION_CONFIG.HAZARD_WIDTH;
    const h = DIMENSION_CONFIG.HAZARD_HEIGHT;

    // BLUE HAZARD: sharp triple needle spikes
    const bluePal = DIMENSION_PALETTES.BLUE;
    const blueGfx = this.make.graphics({ x: 0, y: 0 }, false);
    const blueSpikes = [
      { left: 1, tip: 7, right: 13, top: 6 },
      { left: 11, tip: 18, right: 25, top: 1 },
      { left: 23, tip: 29, right: 35, top: 6 },
    ];
    for (const s of blueSpikes) {
      blueGfx.fillStyle(bluePal.hazardFill, 1);
      blueGfx.fillTriangle(s.left, h - 1, s.tip, s.top, s.right, h - 1);
      blueGfx.lineStyle(2, bluePal.hazardEdge, 1);
      blueGfx.strokeTriangle(s.left, h - 1, s.tip, s.top, s.right, h - 1);
      blueGfx.lineStyle(1, bluePal.hazardCore, 0.9);
      blueGfx.beginPath();
      blueGfx.moveTo(s.tip, s.top + 3);
      blueGfx.lineTo(s.tip, h - 4);
      blueGfx.strokePath();
    }
    blueGfx.fillStyle(bluePal.hazardEdge, 1);
    blueGfx.fillRect(0, h - 2, w, 2);
    blueGfx.generateTexture(TEXTURE_KEYS.HAZARD_BLUE, w, h);
    blueGfx.destroy();

    // ORANGE HAZARD: broader twin sawtooth + central stepped shard
    const orangePal = DIMENSION_PALETTES.ORANGE;
    const orangeGfx = this.make.graphics({ x: 0, y: 0 }, false);
    const orangeSpikes = [
      { left: 1, tip: 9, right: 17, top: 4 },
      { left: 19, tip: 27, right: 35, top: 4 },
      { left: 10, tip: 18, right: 26, top: 1 },
    ];
    for (const s of orangeSpikes) {
      orangeGfx.fillStyle(orangePal.hazardFill, 1);
      orangeGfx.fillTriangle(s.left, h - 1, s.tip, s.top, s.right, h - 1);
      orangeGfx.lineStyle(2, orangePal.hazardEdge, 1);
      orangeGfx.strokeTriangle(s.left, h - 1, s.tip, s.top, s.right, h - 1);
    }
    // Cross-bar core distinguisher for ORANGE spikes
    orangeGfx.fillStyle(orangePal.hazardCore, 0.9);
    orangeGfx.fillRect(14, h - 9, 8, 3);
    orangeGfx.fillStyle(orangePal.hazardEdge, 1);
    orangeGfx.fillRect(0, h - 2, w, 2);
    orangeGfx.generateTexture(TEXTURE_KEYS.HAZARD_ORANGE, w, h);
    orangeGfx.destroy();

    // SHARED HAZARD: lethal in BOTH dimensions — distinct crimson/white faceted blades
    const sharedGfx = this.make.graphics({ x: 0, y: 0 }, false);
    const sharedSpikes = [
      { left: 1, tip: 9, right: 17, top: 2 },
      { left: 19, tip: 27, right: 35, top: 2 },
      { left: 11, tip: 18, right: 25, top: 6 },
    ];
    for (const s of sharedSpikes) {
      sharedGfx.fillStyle(0x3a0918, 1);
      sharedGfx.fillTriangle(s.left, h - 1, s.tip, s.top, s.right, h - 1);
      sharedGfx.lineStyle(2, 0xff3b6b, 1);
      sharedGfx.strokeTriangle(s.left, h - 1, s.tip, s.top, s.right, h - 1);
      sharedGfx.lineStyle(1, 0xffffff, 0.95);
      sharedGfx.beginPath();
      sharedGfx.moveTo(s.tip, s.top + 3);
      sharedGfx.lineTo(s.tip, h - 5);
      sharedGfx.strokePath();
    }
    sharedGfx.fillStyle(0xffffff, 0.95);
    sharedGfx.fillRect(0, h - 2, w, 2);
    sharedGfx.generateTexture(TEXTURE_KEYS.HAZARD_SHARED, w, h);
    sharedGfx.destroy();
  }

  private createCollectibleTextures(): void {
    const size = COLLECTIBLE_CONFIG.SIZE;
    const c = size / 2;

    // 1. HEART: glowing red/pink geometric heart
    const heart = this.make.graphics({ x: 0, y: 0 }, false);
    heart.fillStyle(0xff2e63, 0.2);
    heart.fillCircle(c, c, 14);
    heart.fillStyle(0xff2e63, 1);
    heart.fillCircle(c - 4.5, c - 3, 5.5);
    heart.fillCircle(c + 4.5, c - 3, 5.5);
    heart.fillTriangle(c - 9.5, c - 1, c + 9.5, c - 1, c, c + 10);
    heart.lineStyle(1.5, 0xffb3c9, 0.95);
    heart.beginPath();
    heart.moveTo(c - 7.5, c - 5);
    heart.lineTo(c - 3.5, c - 6.5);
    heart.strokePath();
    heart.generateTexture(TEXTURE_KEYS.COLLECTIBLE_HEART, size, size);
    heart.destroy();

    // 2. SHIELD: distinct translucent blue hexagonal shield emblem
    const shield = this.make.graphics({ x: 0, y: 0 }, false);
    shield.fillStyle(0x2997ff, 0.2);
    shield.fillCircle(c, c, 14);
    shield.fillStyle(0x0a254d, 1);
    shield.beginPath();
    shield.moveTo(c, 4);
    shield.lineTo(size - 5, 8);
    shield.lineTo(size - 6, 17);
    shield.lineTo(c, size - 4);
    shield.lineTo(6, 17);
    shield.lineTo(5, 8);
    shield.closePath();
    shield.fillPath();
    shield.lineStyle(2, 0x29b6ff, 1);
    shield.strokePath();
    shield.fillStyle(0x80d8ff, 0.95);
    shield.fillRect(c - 1.5, 9, 3, 12);
    shield.fillRect(c - 5, 13, 10, 3);
    shield.generateTexture(TEXTURE_KEYS.COLLECTIBLE_SHIELD, size, size);
    shield.destroy();

    // 3. INVINCIBILITY: flowing golden-yellow star energy core
    const inv = this.make.graphics({ x: 0, y: 0 }, false);
    inv.fillStyle(0xffe600, 0.24);
    inv.fillCircle(c, c, 14);
    inv.lineStyle(2, 0xffe600, 1);
    inv.strokeCircle(c, c, 11);
    inv.fillStyle(0xfff59d, 1);
    inv.fillTriangle(c, 3, c - 3.5, c, c + 3.5, c);
    inv.fillTriangle(c, size - 3, c - 3.5, c, c + 3.5, c);
    inv.fillTriangle(3, c, c, c - 3.5, c, c + 3.5);
    inv.fillTriangle(size - 3, c, c, c - 3.5, c, c + 3.5);
    inv.fillStyle(0xffffff, 1);
    inv.fillCircle(c, c, 3.5);
    inv.generateTexture(TEXTURE_KEYS.COLLECTIBLE_INVINCIBILITY, size, size);
    inv.destroy();

    // 4. 2X MULTIPLIER: golden octagonal X2 emblem
    const mult = this.make.graphics({ x: 0, y: 0 }, false);
    mult.fillStyle(0xffc400, 0.2);
    mult.fillCircle(c, c, 14);
    mult.fillStyle(0x362204, 1);
    mult.beginPath();
    mult.moveTo(c, 3);
    mult.lineTo(size - 3, c);
    mult.lineTo(c, size - 3);
    mult.lineTo(3, c);
    mult.closePath();
    mult.fillPath();
    mult.lineStyle(2, 0xffd54f, 1);
    mult.strokePath();
    // Draw crisp "2X" inside badge
    mult.lineStyle(2, 0xfff3c4, 1);
    // "2" on left
    mult.beginPath();
    mult.moveTo(7.5, 12);
    mult.lineTo(13, 12);
    mult.lineTo(13, 15);
    mult.lineTo(7.5, 18.5);
    mult.lineTo(13, 18.5);
    // "X" on right
    mult.moveTo(16, 11.5);
    mult.lineTo(22, 18.5);
    mult.moveTo(22, 11.5);
    mult.lineTo(16, 18.5);
    mult.strokePath();
    mult.generateTexture(TEXTURE_KEYS.COLLECTIBLE_2X, size, size);
    mult.destroy();

    // 5. MYSTERY (?): purple glowing orb with question mark
    const mystery = this.make.graphics({ x: 0, y: 0 }, false);
    mystery.fillStyle(0xb968ff, 0.24);
    mystery.fillCircle(c, c, 14);
    mystery.fillStyle(0x280d45, 1);
    mystery.fillCircle(c, c, 11);
    mystery.lineStyle(2, 0xc77dff, 1);
    mystery.strokeCircle(c, c, 11);
    // Crisp "?" vector strokes
    mystery.lineStyle(2.2, 0xf3e5ff, 1);
    mystery.beginPath();
    mystery.moveTo(11.5, 11.5);
    mystery.lineTo(13, 9);
    mystery.lineTo(17, 9);
    mystery.lineTo(18.5, 11.5);
    mystery.lineTo(15, 15);
    mystery.lineTo(15, 17);
    mystery.strokePath();
    mystery.fillStyle(0xf3e5ff, 1);
    mystery.fillRect(14, 19.5, 2.5, 2.5);
    mystery.generateTexture(TEXTURE_KEYS.COLLECTIBLE_MYSTERY, size, size);
    mystery.destroy();

    // 6. WINGS: bright aero-mint/white twin geometric wings
    const wings = this.make.graphics({ x: 0, y: 0 }, false);
    wings.fillStyle(0x64ffda, 0.2);
    wings.fillCircle(c, c, 14);
    wings.fillStyle(0xe0fff8, 1);
    wings.lineStyle(1.6, 0x64ffda, 1);
    // Left wing
    wings.beginPath();
    wings.moveTo(c - 2, c + 3);
    wings.lineTo(3, c - 6);
    wings.lineTo(5, c - 1);
    wings.lineTo(3, c + 2);
    wings.lineTo(c - 3, c + 5);
    wings.closePath();
    wings.fillPath();
    wings.strokePath();
    // Right wing
    wings.beginPath();
    wings.moveTo(c + 2, c + 3);
    wings.lineTo(size - 3, c - 6);
    wings.lineTo(size - 5, c - 1);
    wings.lineTo(size - 3, c + 2);
    wings.lineTo(c + 3, c + 5);
    wings.closePath();
    wings.fillPath();
    wings.strokePath();
    wings.generateTexture(TEXTURE_KEYS.COLLECTIBLE_WINGS, size, size);
    wings.destroy();
  }

  private createPlayerAuraTextures(): void {
    // Blue translucent hexagonal barrier for Shield
    const shieldSize = 58;
    const sc = shieldSize / 2;
    const shieldAura = this.make.graphics({ x: 0, y: 0 }, false);
    const hexR = 25;
    shieldAura.fillStyle(0x1e88ff, 0.14);
    shieldAura.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = sc + Math.cos(a) * hexR;
      const py = sc + Math.sin(a) * hexR;
      if (i === 0) shieldAura.moveTo(px, py);
      else shieldAura.lineTo(px, py);
    }
    shieldAura.closePath();
    shieldAura.fillPath();
    shieldAura.lineStyle(2.5, 0x29b6ff, 0.95);
    shieldAura.strokePath();
    shieldAura.lineStyle(1.2, 0x80d8ff, 0.7);
    shieldAura.strokeCircle(sc, sc, 21);
    shieldAura.generateTexture(TEXTURE_KEYS.PLAYER_SHIELD_AURA, shieldSize, shieldSize);
    shieldAura.destroy();

    // Flowing yellow/gold orbiting energy arcs for Invincibility
    const invSize = 64;
    const ic = invSize / 2;
    const invAura = this.make.graphics({ x: 0, y: 0 }, false);
    invAura.fillStyle(0xffe600, 0.12);
    invAura.fillCircle(ic, ic, 27);
    invAura.lineStyle(3, 0xffe600, 0.96);
    invAura.beginPath();
    invAura.arc(ic, ic, 24, 0.1, Math.PI * 0.85, false);
    invAura.strokePath();
    invAura.beginPath();
    invAura.arc(ic, ic, 24, Math.PI + 0.1, Math.PI * 1.85, false);
    invAura.strokePath();
    invAura.lineStyle(2, 0xfff59d, 0.9);
    invAura.beginPath();
    invAura.arc(ic, ic, 29, Math.PI * 0.35, Math.PI * 0.95, false);
    invAura.strokePath();
    invAura.beginPath();
    invAura.arc(ic, ic, 29, Math.PI * 1.35, Math.PI * 1.95, false);
    invAura.strokePath();
    invAura.generateTexture(TEXTURE_KEYS.PLAYER_INVINCIBLE_AURA, invSize, invSize);
    invAura.destroy();

    // Left & right physical wing textures for Wings buff
    const wingW = 18;
    const wingH = 22;
    const leftWing = this.make.graphics({ x: 0, y: 0 }, false);
    leftWing.fillStyle(0xdffef5, 0.96);
    leftWing.lineStyle(1.6, 0x64ffda, 1);
    leftWing.beginPath();
    leftWing.moveTo(wingW - 1, wingH * 0.65);
    leftWing.lineTo(2, 2);
    leftWing.lineTo(6, wingH * 0.45);
    leftWing.lineTo(1, wingH * 0.58);
    leftWing.lineTo(8, wingH * 0.78);
    leftWing.lineTo(wingW - 1, wingH * 0.85);
    leftWing.closePath();
    leftWing.fillPath();
    leftWing.strokePath();
    leftWing.generateTexture(TEXTURE_KEYS.PLAYER_WING_LEFT, wingW, wingH);
    leftWing.destroy();

    const rightWing = this.make.graphics({ x: 0, y: 0 }, false);
    rightWing.fillStyle(0xdffef5, 0.96);
    rightWing.lineStyle(1.6, 0x64ffda, 1);
    rightWing.beginPath();
    rightWing.moveTo(1, wingH * 0.65);
    rightWing.lineTo(wingW - 2, 2);
    rightWing.lineTo(wingW - 6, wingH * 0.45);
    rightWing.lineTo(wingW - 1, wingH * 0.58);
    rightWing.lineTo(wingW - 8, wingH * 0.78);
    rightWing.lineTo(1, wingH * 0.85);
    rightWing.closePath();
    rightWing.fillPath();
    rightWing.strokePath();
    rightWing.generateTexture(TEXTURE_KEYS.PLAYER_WING_RIGHT, wingW, wingH);
    rightWing.destroy();
  }

  private createParticleTexture(): void {
    const size = 6;
    const gfx = this.make.graphics({ x: 0, y: 0 }, false);

    gfx.fillStyle(0xffffff, 1);
    gfx.fillRect(0, 0, size, size);

    gfx.generateTexture(TEXTURE_KEYS.PARTICLE, size, size);
    gfx.destroy();
  }
}
