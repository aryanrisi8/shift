import Phaser from 'phaser';
import {
  COLORS,
  DIMENSION_CONFIG,
  DIMENSION_PALETTES,
  GAME_CONFIG,
  HEART_CONFIG,
  PLAYER_CONFIG,
  SCENE_KEYS,
  SCORE_CONFIG,
  TEXTURE_KEYS,
  WORLD_CONFIG,
  type ActiveBuffType,
  type DifficultyPhase,
  type Dimension,
} from '../config/constants';
import { Collectible } from '../entities/Collectible';
import { DimensionHazard } from '../entities/DimensionHazard';
import { Player } from '../entities/Player';
import { BuffManager, type AppliedBuffOutcome } from '../systems/BuffManager';
import { DifficultyManager } from '../systems/DifficultyManager';
import {
  DimensionManager,
  type DimensionChangeEvent,
} from '../systems/DimensionManager';
import { HeartInventory } from '../systems/HeartInventory';
import { ObstacleSpawner } from '../systems/ObstacleSpawner';
import { PatternGenerator } from '../systems/PatternGenerator';
import { ScoreManager } from '../systems/ScoreManager';
import { SettingsManager } from '../systems/SettingsManager';
import { BuffHud } from '../ui/BuffHud';
import { GameOverOverlay } from '../ui/GameOverOverlay';
import { PauseOverlay } from '../ui/PauseOverlay';
import { RevivalOverlay } from '../ui/RevivalOverlay';
import type { TestingModeController } from '../dev/TestingMode';

type RunState = 'PLAYING' | 'PAUSED' | 'REVIVAL_PROMPT' | 'GAME_OVER';

export class GameScene extends Phaser.Scene {
  private dimensionManager!: DimensionManager;
  private difficultyManager!: DifficultyManager;
  private patternGenerator!: PatternGenerator;
  private obstacleSpawner!: ObstacleSpawner;
  private scoreManager!: ScoreManager;
  private buffManager!: BuffManager;
  private heartInventory!: HeartInventory;
  private settingsManager!: SettingsManager;
  private pauseOverlay!: PauseOverlay;
  private revivalOverlay!: RevivalOverlay;
  private gameOverOverlay!: GameOverOverlay;
  private unsubscribeDimension?: () => void;
  private unsubscribeSettings?: () => void;

  private player!: Player;
  private gapProtectionZone!: Phaser.GameObjects.Zone;
  private horizonStrip!: Phaser.GameObjects.Rectangle;
  private pitAbyss!: Phaser.GameObjects.Rectangle;
  private pitRimGlow!: Phaser.GameObjects.Rectangle;
  private farGrid!: Phaser.GameObjects.TileSprite;
  private midSilhouettes!: Phaser.GameObjects.TileSprite;
  private transitionOverlay!: Phaser.GameObjects.Rectangle;
  private worldFxEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  private groundGroup!: Phaser.GameObjects.Group;
  private platformGroup!: Phaser.GameObjects.Group;
  private hazardGroup!: Phaser.GameObjects.Group;
  private collectibleGroup!: Phaser.GameObjects.Group;

  private dimensionLabel!: Phaser.GameObjects.Text;
  private controlsHintText!: Phaser.GameObjects.Text;
  private heartsHudText!: Phaser.GameObjects.Text;
  private phaseHudText!: Phaser.GameObjects.Text;
  private distanceText!: Phaser.GameObjects.Text;
  private bestDistanceText!: Phaser.GameObjects.Text;
  private pauseButtonBg!: Phaser.GameObjects.Rectangle;
  private pauseButtonText!: Phaser.GameObjects.Text;
  private buffHud!: BuffHud;
  private spawnerDebugText?: Phaser.GameObjects.Text;
  private activeToast?: Phaser.GameObjects.Text;
  private activeToastTween?: Phaser.Tweens.Tween;

  private lastDebugSignature = '';
  private lastDisplayedDistance = -1;
  private lastHeartsSignature = '';
  private lastDisplayedPhase: DifficultyPhase | '' = '';
  private initialStoredBest = 0;
  private brokeBestMidRun = false;

  private absorbedShieldHazards = new WeakSet<DimensionHazard>();
  private clearedHazardSparks = new WeakSet<DimensionHazard>();

  private camDipY = 0;
  private wasOverOpenGap = false;
  private wingsTrailCooldownMs = 0;

  private runState: RunState = 'PLAYING';
  private isRestarting = false;
  private isReturningToMenu = false;
  private hasShutdown = false;
  private runElapsedMs = 0;
  private peakSpeedPx = 340;
  private promptEnteredAtMs = -Infinity;
  private gameOverAtMs = -Infinity;

  private jumpKey?: Phaser.Input.Keyboard.Key;
  private enterKey?: Phaser.Input.Keyboard.Key;
  private shiftKey?: Phaser.Input.Keyboard.Key;
  private altSwitchKey?: Phaser.Input.Keyboard.Key;
  private reviveKey?: Phaser.Input.Keyboard.Key;
  private endRunKey?: Phaser.Input.Keyboard.Key;
  private escKey?: Phaser.Input.Keyboard.Key;
  private pauseKey?: Phaser.Input.Keyboard.Key;
  private windowBlurHandler?: () => void;
  private visibilityChangeHandler?: () => void;

  private bgTween?: Phaser.Tweens.Tween;
  private overlayTween?: Phaser.Tweens.Tween;
  private gridPulseTween?: Phaser.Tweens.Tween;
  private hudPulseTween?: Phaser.Tweens.Tween;
  private phasePulseTween?: Phaser.Tweens.Tween;
  private testingMode?: TestingModeController;
  private sceneGeneration = 0;
  private lastUpdateDurationMs = 0;
  private maxUpdateDurationMs = 0;

  constructor() {
    super({ key: SCENE_KEYS.GAME });
  }

  public create(): void {
    const mountGeneration = ++this.sceneGeneration;
    this.runState = 'PLAYING';
    this.isRestarting = false;
    this.isReturningToMenu = false;
    this.hasShutdown = false;
    this.runElapsedMs = 0;
    this.promptEnteredAtMs = -Infinity;
    this.gameOverAtMs = -Infinity;
    this.lastUpdateDurationMs = 0;
    this.maxUpdateDurationMs = 0;
    this.input.enabled = true;
    this.physics?.world?.resume?.();
    this.cameras.main.setScroll(0, 0);
    this.cameras.main.resetFX();
    this.lastDebugSignature = '';
    this.lastDisplayedDistance = -1;
    this.lastHeartsSignature = '';
    this.lastDisplayedPhase = '';
    this.camDipY = 0;
    this.wasOverOpenGap = false;
    this.wingsTrailCooldownMs = 0;
    this.brokeBestMidRun = false;
    this.absorbedShieldHazards = new WeakSet<DimensionHazard>();
    this.clearedHazardSparks = new WeakSet<DimensionHazard>();

    this.dimensionManager = new DimensionManager(DIMENSION_CONFIG.INITIAL_DIMENSION);
    this.scoreManager = new ScoreManager();
    this.initialStoredBest = this.scoreManager.getBestDistance();
    this.difficultyManager = new DifficultyManager(
      this.scoreManager.getActualWorldDistanceMetres()
    );
    this.peakSpeedPx = this.difficultyManager.getScrollSpeed();
    this.buffManager = new BuffManager();
    this.heartInventory = new HeartInventory();
    this.settingsManager = new SettingsManager();

    this.createEnvironment();
    this.createPlayerAndPhysics();
    this.createObstacleSystem();
    this.createTransitionOverlay();
    this.createHud();
    this.pauseOverlay = new PauseOverlay(this, {
      onResume: () => this.resumeRun(),
      onRestart: () => this.restartRun(),
      onMainMenu: () => this.returnToMainMenu(),
    });
    this.revivalOverlay = new RevivalOverlay(
      this,
      () => this.reviveRun(),
      () => this.endRunFromPrompt()
    );
    this.gameOverOverlay = new GameOverOverlay(
      this,
      () => this.restartRun(),
      () => this.returnToMainMenu()
    );
    this.createInput();

    this.applyDimensionState(this.dimensionManager.getActiveDimension(), false);
    this.applySettings();
    this.unsubscribeSettings = this.settingsManager.subscribe(() => {
      this.applySettings();
    });
    this.unsubscribeDimension = this.dimensionManager.subscribe((event) => {
      this.handleDimensionChanged(event);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);

    if (import.meta.env.DEV) {
      void import('../dev/TestingMode').then(({ mountTestingMode }) => {
        if (this.hasShutdown || mountGeneration !== this.sceneGeneration) {
          return;
        }
        this.testingMode?.destroy();
        this.testingMode = mountTestingMode({
          getRunState: () => this.runState,
          getDimension: () => this.dimensionManager.getActiveDimension(),
          player: this.player,
          obstacleSpawner: this.obstacleSpawner,
          scoreManager: this.scoreManager,
          difficultyManager: this.difficultyManager,
          buffManager: this.buffManager,
          heartInventory: this.heartInventory,
          applyBuffOutcome: (outcome) => this.handleAppliedBuffOutcome(outcome),
          triggerFatal: () => this.handleFatalTrigger(),
          reviveRun: () => this.reviveRun(),
          endRunFromPrompt: () => this.endRunFromPrompt(),
          syncHud: () => {
            this.lastDisplayedDistance = -1;
            this.lastHeartsSignature = '';
            this.syncDifficultyFromDistance(true, false);
            this.updateScoreHud();
            this.updateHeartsAndBuffHud();
            this.syncGapProtectionSupport();
            this.syncPlayerBuffVisuals();
          },
          getPerfStats: () => ({
            updateDurationMs: Number(this.lastUpdateDurationMs.toFixed(2)),
            maxUpdateDurationMs: Number(this.maxUpdateDurationMs.toFixed(2)),
          }),
        });
      });
    }
  }

  public override update(_time: number, delta: number): void {
    if (this.runState === 'PLAYING') {
      const updateStartMs = import.meta.env.DEV ? performance.now() : 0;
      try {
        this.updatePlayingFrame(delta);
      } finally {
        if (import.meta.env.DEV) {
          const elapsed = performance.now() - updateStartMs;
          this.lastUpdateDurationMs = elapsed;
          if (elapsed > this.maxUpdateDurationMs) {
            this.maxUpdateDurationMs = elapsed;
          }
        }
      }
    }

    if (import.meta.env.DEV) {
      this.testingMode?.update();
    }
  }

  private updatePlayingFrame(delta: number): void {
    const deltaSeconds = Math.min(delta / 1000, 0.05);
    const deltaMs = deltaSeconds * 1000;
    this.runElapsedMs += deltaMs;

    this.dimensionManager.update(deltaMs);
    this.syncDifficultyFromDistance(false, true);

    this.scrollWorld(deltaSeconds);
    this.obstacleSpawner.update(deltaSeconds);

    const wasInvincibleBeforeUpdate = this.buffManager.isInvincible();
    const wasPendingBeforeUpdate = this.buffManager.isInvincibilityPendingExpiration();
    const wasMultiplierActive = this.buffManager.getActiveBuff() === 'MULTIPLIER_2X';
    const canSafelyExpireInvincibility =
      this.buffManager.getActiveBuff() === 'INVINCIBILITY'
        ? this.obstacleSpawner.isSafeForInvincibilityExpiration(
            this.player.x,
            PLAYER_CONFIG.WIDTH / 2,
            this.player.getSpeed(),
            this.player.isGroundedOnGroundSurface(),
            this.player.isFallingOrAirborne()
          )
        : true;

    this.buffManager.update(deltaMs, canSafelyExpireInvincibility);

    if (!wasPendingBeforeUpdate && this.buffManager.isInvincibilityPendingExpiration()) {
      this.spawnPickupFeedback('INVINCIBILITY HOLDING FOR SAFE EXIT', '#ffab40');
    } else if (wasInvincibleBeforeUpdate && !this.buffManager.isInvincible()) {
      this.spawnPickupFeedback('SAFE EXIT: INVINCIBILITY ENDED', '#ffe600');
      this.player.playPulseRing(0xffe600, 1.15, 0.7, 190, 0.12);
    } else if (wasMultiplierActive && this.buffManager.getActiveBuff() === null) {
      this.player.playMultiplierExpireEffect();
      this.spawnPickupFeedback('2X EXPIRED', '#ffd54f');
      this.playScreenFlash(0xffd54f, 0.1, 130);
    }

    // Track continuous Wings gap crossing on normal ground baseline; consume only after safe exit.
    const halfW = PLAYER_CONFIG.WIDTH / 2;
    const isOverOpenGap = !this.obstacleSpawner.hasAnyGroundSegmentOverlap(
      this.player.x - halfW,
      this.player.x + halfW
    );
    if (!this.wasOverOpenGap && isOverOpenGap && !this.player.isGrounded()) {
      const gapAccent = DIMENSION_PALETTES[this.dimensionManager.getActiveDimension()].accent;
      this.emitWorldFx(this.player.x - halfW, WORLD_CONFIG.GROUND_Y, gapAccent, 3);
    }
    this.wasOverOpenGap = isOverOpenGap;

    const hasSafeReturnGround = this.obstacleSpawner.hasSafeGroundFootprint(
      this.player.x,
      halfW
    );
    const wingsGapResult = this.buffManager.updateGapCrossingState(
      isOverOpenGap,
      this.player.isGroundedOnGroundSurface(),
      hasSafeReturnGround
    );
    if (this.buffManager.isWingsCrossingGap()) {
      this.wingsTrailCooldownMs -= deltaMs;
      if (this.wingsTrailCooldownMs <= 0) {
        this.wingsTrailCooldownMs = 65;
        this.emitWorldFx(
          this.player.x - 10,
          this.player.y + PLAYER_CONFIG.HEIGHT / 2,
          0x64ffda,
          2
        );
      }
    } else {
      this.wingsTrailCooldownMs = 0;
    }
    if (wingsGapResult.consumedWings) {
      this.player.playWingsConsumeEffect();
      this.spawnPickupFeedback('WINGS USED', '#64ffda');
    }

    this.scoreManager.addDistancePixels(
      this.player.getSpeed() * deltaSeconds,
      this.buffManager.getScoreMultiplier()
    );
    this.syncDifficultyFromDistance(false, true);
    this.updateScoreHud();
    this.updateHeartsAndBuffHud();

    this.syncGapProtectionSupport();
    this.syncPlayerBuffVisuals();
    this.player.update(deltaSeconds);

    // Emit subtle trailing sparks as the player clears active hazards (never ahead of the player).
    this.obstacleSpawner.forEachNewlyClearedActiveHazard(
      this.player.x - halfW - 6,
      this.clearedHazardSparks,
      (hx, hy, color) => {
        this.emitWorldFx(hx, hy - 8, color, 3);
      }
    );

    if (this.camDipY > 0.02) {
      this.camDipY *= Math.exp(-18 * deltaSeconds);
    } else {
      this.camDipY = 0;
    }
    this.cameras.main.setScroll(0, this.settingsManager.isScreenShakeEnabled() ? -this.camDipY : 0);

    if (this.player.y - PLAYER_CONFIG.HEIGHT / 2 > WORLD_CONFIG.FALL_DEATH_Y) {
      this.handleFatalTrigger();
      return;
    }

    this.updateSpawnerDebugHud();
  }

  private createEnvironment(): void {
    this.horizonStrip = this.add
      .rectangle(
        GAME_CONFIG.WIDTH / 2,
        WORLD_CONFIG.GROUND_Y - 56,
        GAME_CONFIG.WIDTH,
        112,
        COLORS.BACKGROUND_HORIZON,
        0.55
      )
      .setDepth(0);

    this.farGrid = this.add
      .tileSprite(0, 0, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT, TEXTURE_KEYS.BG_FAR_GRID)
      .setOrigin(0, 0)
      .setDepth(1)
      .setAlpha(0.65);

    this.pitAbyss = this.add
      .rectangle(
        GAME_CONFIG.WIDTH / 2,
        WORLD_CONFIG.GROUND_Y + WORLD_CONFIG.GROUND_HEIGHT / 2,
        GAME_CONFIG.WIDTH,
        WORLD_CONFIG.GROUND_HEIGHT,
        0x03060e,
        0.72
      )
      .setDepth(1.5);

    this.pitRimGlow = this.add
      .rectangle(
        GAME_CONFIG.WIDTH / 2,
        WORLD_CONFIG.GROUND_Y + 4,
        GAME_CONFIG.WIDTH,
        8,
        DIMENSION_PALETTES.BLUE.groundEdge,
        0.16
      )
      .setDepth(1.6);

    const silhouetteHeight = 160;
    this.midSilhouettes = this.add
      .tileSprite(
        0,
        WORLD_CONFIG.GROUND_Y - silhouetteHeight,
        GAME_CONFIG.WIDTH,
        silhouetteHeight,
        TEXTURE_KEYS.BG_MID_SILHOUETTE
      )
      .setOrigin(0, 0)
      .setDepth(2);

    this.worldFxEmitter = this.add
      .particles(0, 0, TEXTURE_KEYS.PARTICLE, {
        speedX: { min: -140, max: -35 },
        speedY: { min: -70, max: -15 },
        scale: { start: 0.75, end: 0 },
        alpha: { start: 0.72, end: 0 },
        lifespan: 190,
        emitting: false,
      })
      .setDepth(8.5);
  }

  private createPlayerAndPhysics(): void {
    const startY = WORLD_CONFIG.GROUND_Y - PLAYER_CONFIG.HEIGHT / 2;
    this.player = new Player(this, PLAYER_CONFIG.START_X, startY);
    this.player.setOnLandCallback((impactSpeed, footX, footY) => {
      if (this.settingsManager.isScreenShakeEnabled()) {
        const intensity = Math.max(0.35, Math.min(1, impactSpeed / 580));
        this.camDipY = Math.max(this.camDipY, 2.2 * intensity);
      }
      if (footY < WORLD_CONFIG.GROUND_Y - 6) {
        const accent = DIMENSION_PALETTES[this.dimensionManager.getActiveDimension()].accent;
        this.emitWorldFx(footX, footY, accent, 5);
      }
    });

    this.groundGroup = this.add.group();
    this.platformGroup = this.add.group();
    this.hazardGroup = this.add.group();
    this.collectibleGroup = this.add.group();

    this.physics.add.collider(this.player, this.groundGroup);

    // Invisible top-only support plane aligned at exact WORLD_CONFIG.GROUND_Y.
    // Enabled only while Wings or Invincibility provides continuous gap protection.
    this.gapProtectionZone = this.add
      .zone(
        PLAYER_CONFIG.START_X - 112,
        WORLD_CONFIG.GROUND_Y,
        256,
        WORLD_CONFIG.GROUND_HEIGHT
      )
      .setOrigin(0, 0);
    this.physics.add.existing(this.gapProtectionZone, false);
    const zoneBody = this.gapProtectionZone.body as Phaser.Physics.Arcade.Body;
    zoneBody.setAllowGravity(false);
    zoneBody.setImmovable(true);
    zoneBody.setFriction(0, 0);
    zoneBody.setVelocity(0, 0);
    zoneBody.moves = false;
    zoneBody.setSize(256, WORLD_CONFIG.GROUND_HEIGHT, false);
    zoneBody.checkCollision.up = true;
    zoneBody.checkCollision.down = false;
    zoneBody.checkCollision.left = false;
    zoneBody.checkCollision.right = false;
    zoneBody.updateFromGameObject();
    zoneBody.enable = false;

    this.physics.add.collider(
      this.player,
      this.gapProtectionZone,
      undefined,
      () => this.isGapProtectionColliderActive(),
      this
    );

    this.physics.add.collider(this.player, this.platformGroup);
    this.physics.add.overlap(
      this.player,
      this.hazardGroup,
      this.handleHazardOverlap,
      undefined,
      this
    );
    this.physics.add.overlap(
      this.player,
      this.collectibleGroup,
      this.handleCollectibleOverlap,
      undefined,
      this
    );
  }

  private createObstacleSystem(): void {
    this.patternGenerator = new PatternGenerator({
      difficultyManager: this.difficultyManager,
    });
    this.obstacleSpawner = new ObstacleSpawner(
      this,
      this.patternGenerator,
      this.platformGroup,
      this.hazardGroup,
      this.dimensionManager.getActiveDimension(),
      this.difficultyManager.getScrollSpeed(),
      this.groundGroup,
      this.collectibleGroup
    );
    this.obstacleSpawner.initialize();
  }

  private createTransitionOverlay(): void {
    this.transitionOverlay = this.add
      .rectangle(
        GAME_CONFIG.WIDTH / 2,
        GAME_CONFIG.HEIGHT / 2,
        GAME_CONFIG.WIDTH,
        GAME_CONFIG.HEIGHT,
        DIMENSION_PALETTES.BLUE.transitionTint,
        0
      )
      .setScrollFactor(0)
      .setDepth(18);
  }

  private createHud(): void {
    this.dimensionLabel = this.add
      .text(18, 14, 'DIMENSION: BLUE', {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: DIMENSION_PALETTES.BLUE.accentHex,
      })
      .setScrollFactor(0)
      .setDepth(20);

    this.controlsHintText = this.add
      .text(18, 35, 'SPACE : JUMP   |   SHIFT / E : SWITCH   |   ESC / P : PAUSE', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLORS.HUD_MUTED,
      })
      .setScrollFactor(0)
      .setDepth(20)
      .setAlpha(0.95);

    this.heartsHudText = this.add
      .text(18, 56, '', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ff5c8a',
      })
      .setScrollFactor(0)
      .setDepth(20);

    this.phaseHudText = this.add
      .text(18, 76, 'PHASE: LEARNING', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#7beeff',
      })
      .setScrollFactor(0)
      .setDepth(20)
      .setAlpha(0.9);

    this.distanceText = this.add
      .text(GAME_CONFIG.WIDTH - 18, 12, '0 m', {
        fontFamily: 'monospace',
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(20);

    this.bestDistanceText = this.add
      .text(
        GAME_CONFIG.WIDTH - 18,
        38,
        `BEST: ${this.scoreManager.getBestDistance()} m`,
        {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: COLORS.HUD_MUTED,
        }
      )
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(20);

    this.buffHud = new BuffHud(this);

    const pauseBtnX = GAME_CONFIG.WIDTH - 226;
    const pauseBtnY = 78;
    this.pauseButtonBg = this.add
      .rectangle(pauseBtnX, pauseBtnY, 34, 34, 0x0a1326, 0.9)
      .setStrokeStyle(1.5, DIMENSION_PALETTES.BLUE.accent, 0.78)
      .setScrollFactor(0)
      .setDepth(22)
      .setInteractive({ useHandCursor: true });

    this.pauseButtonText = this.add
      .text(pauseBtnX, pauseBtnY, '||', {
        fontFamily: 'monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(23);

    this.pauseButtonBg.on('pointerover', this.handlePauseButtonOver, this);
    this.pauseButtonBg.on('pointerout', this.handlePauseButtonOut, this);
    this.pauseButtonBg.on('pointerdown', this.handlePauseButtonDown, this);
    this.pauseButtonBg.on('pointerup', this.handlePauseButtonUp, this);

    this.updatePhaseHud();
    this.updateScoreHud();
    this.updateHeartsAndBuffHud();

    if (import.meta.env.DEV) {
      this.spawnerDebugText = this.add
        .text(18, GAME_CONFIG.HEIGHT - 22, '', {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: COLORS.HUD_MUTED,
        })
        .setScrollFactor(0)
        .setDepth(20)
        .setAlpha(0.7);
      this.updateSpawnerDebugHud();
    }
  }

  private createInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) {
      return;
    }

    keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.ENTER,
      Phaser.Input.Keyboard.KeyCodes.SHIFT,
      Phaser.Input.Keyboard.KeyCodes.E,
      Phaser.Input.Keyboard.KeyCodes.R,
      Phaser.Input.Keyboard.KeyCodes.X,
      Phaser.Input.Keyboard.KeyCodes.ESC,
      Phaser.Input.Keyboard.KeyCodes.P,
    ]);

    this.jumpKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.enterKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.shiftKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.altSwitchKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.reviveKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    this.endRunKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this.escKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.pauseKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.P);

    keyboard.on('keydown-SPACE', this.handleSpaceKeyDown, this);
    keyboard.on('keydown-ENTER', this.handleEnterKeyDown, this);
    keyboard.on('keydown-SHIFT', this.handleSwitchKeyDown, this);
    keyboard.on('keydown-E', this.handleSwitchKeyDown, this);
    keyboard.on('keydown-R', this.handleReviveKeyDown, this);
    keyboard.on('keydown-X', this.handleEndRunKeyDown, this);
    keyboard.on('keydown-ESC', this.handleEscKeyDown, this);
    keyboard.on('keydown-P', this.handlePauseKeyDown, this);

    this.windowBlurHandler = () => {
      if (this.runState === 'PLAYING') {
        this.pauseRun();
      }
    };
    this.visibilityChangeHandler = () => {
      if (typeof document !== 'undefined' && document.hidden && this.runState === 'PLAYING') {
        this.pauseRun();
      }
    };

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('blur', this.windowBlurHandler);
    }
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', this.visibilityChangeHandler);
    }
  }

  private handleSpaceKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) {
      return;
    }

    if (this.runState === 'PLAYING') {
      this.player.requestJump();
      return;
    }

    if (this.runState === 'GAME_OVER') {
      this.tryRestartFromKeyboard();
    }
  };

  private handleEnterKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) {
      return;
    }

    if (this.runState === 'REVIVAL_PROMPT') {
      this.tryReviveFromKeyboard();
      return;
    }

    if (this.runState === 'GAME_OVER') {
      this.tryRestartFromKeyboard();
    }
  };

  private handleReviveKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || this.runState !== 'REVIVAL_PROMPT') {
      return;
    }
    this.tryReviveFromKeyboard();
  };

  private handleEndRunKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || this.runState !== 'REVIVAL_PROMPT') {
      return;
    }
    this.tryEndRunFromKeyboard();
  };

  private handlePauseKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) {
      return;
    }
    if (this.runState === 'PLAYING') {
      this.pauseRun();
    } else if (this.runState === 'PAUSED') {
      this.resumeRun();
    }
  };

  private handleEscKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) {
      return;
    }
    if (this.runState === 'PLAYING') {
      this.pauseRun();
      return;
    }
    if (this.runState === 'PAUSED') {
      this.resumeRun();
      return;
    }
    if (this.runState === 'REVIVAL_PROMPT') {
      this.tryEndRunFromKeyboard();
    }
  };

  private handlePauseButtonOver(): void {
    this.pauseButtonBg.setFillStyle(0x13335e, 1);
    this.pauseButtonText.setColor(DIMENSION_PALETTES.BLUE.accentHex);
  }

  private handlePauseButtonOut(): void {
    this.pauseButtonBg.setFillStyle(0x0a1326, 0.9);
    this.pauseButtonText.setColor('#e6ffff');
  }

  private handlePauseButtonDown(): void {
    this.pauseButtonBg.setFillStyle(0x1a467a, 1);
  }

  private handlePauseButtonUp(): void {
    this.handlePauseButtonOut();
    this.pauseRun();
  }

  private handleSwitchKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || this.runState !== 'PLAYING') {
      return;
    }

    this.dimensionManager.requestSwitch();
  };

  private tryReviveFromKeyboard(): void {
    if (this.runState !== 'REVIVAL_PROMPT') {
      return;
    }
    if (this.time.now - this.promptEnteredAtMs < SCORE_CONFIG.REVIVE_INPUT_DELAY_MS) {
      return;
    }
    this.reviveRun();
  }

  private tryEndRunFromKeyboard(): void {
    if (this.runState !== 'REVIVAL_PROMPT') {
      return;
    }
    if (this.time.now - this.promptEnteredAtMs < SCORE_CONFIG.REVIVE_INPUT_DELAY_MS) {
      return;
    }
    this.endRunFromPrompt();
  }

  private tryRestartFromKeyboard(): void {
    if (this.runState !== 'GAME_OVER' || this.isRestarting) {
      return;
    }

    if (this.time.now - this.gameOverAtMs < SCORE_CONFIG.RESTART_INPUT_DELAY_MS) {
      return;
    }

    this.restartRun();
  }

  private restartRun(): void {
    if (this.isRestarting || this.isReturningToMenu || this.hasShutdown) {
      return;
    }

    this.isRestarting = true;
    this.physics?.world?.resume?.();
    this.scene.restart();
  }

  private pauseRun(): void {
    if (
      this.runState !== 'PLAYING' ||
      this.hasShutdown ||
      this.isRestarting ||
      this.isReturningToMenu
    ) {
      return;
    }

    this.runState = 'PAUSED';
    this.dimensionManager.setSwitchingEnabled(false);
    this.player.setPaused(true);
    this.physics?.world?.pause?.();
    this.pauseSceneTweens();

    if (this.pauseButtonBg.scene) {
      this.pauseButtonBg.disableInteractive();
      this.pauseButtonBg.setVisible(false);
    }
    if (this.pauseButtonText.scene) {
      this.pauseButtonText.setVisible(false);
    }

    this.pauseOverlay.show();
  }

  private resumeRun(): void {
    if (
      this.runState !== 'PAUSED' ||
      this.hasShutdown ||
      this.isRestarting ||
      this.isReturningToMenu
    ) {
      return;
    }

    this.pauseOverlay.hide();
    this.runState = 'PLAYING';
    this.syncGapProtectionSupport();
    this.player.setPaused(false);
    this.physics?.world?.resume?.();
    this.resumeSceneTweens();
    this.dimensionManager.setSwitchingEnabled(true);

    if (this.pauseButtonBg.scene) {
      this.pauseButtonBg.setVisible(true);
      this.pauseButtonBg.setInteractive({ useHandCursor: true });
      this.handlePauseButtonOut();
    }
    if (this.pauseButtonText.scene) {
      this.pauseButtonText.setVisible(true);
    }
  }

  private returnToMainMenu(): void {
    if (this.hasShutdown || this.isRestarting || this.isReturningToMenu) {
      return;
    }

    this.isReturningToMenu = true;
    this.physics?.world?.resume?.();
    this.scene.start(SCENE_KEYS.MENU);
  }

  private pauseSceneTweens(): void {
    this.bgTween?.pause?.();
    this.overlayTween?.pause?.();
    this.gridPulseTween?.pause?.();
    this.hudPulseTween?.pause?.();
    this.phasePulseTween?.pause?.();
    this.activeToastTween?.pause?.();
  }

  private resumeSceneTweens(): void {
    this.bgTween?.resume?.();
    this.overlayTween?.resume?.();
    this.gridPulseTween?.resume?.();
    this.hudPulseTween?.resume?.();
    this.phasePulseTween?.resume?.();
    this.activeToastTween?.resume?.();
  }

  private applySettings(): void {
    const bgEnabled = this.settingsManager.isBackgroundEffectsEnabled();
    const particlesEnabled = this.settingsManager.isParticleEffectsEnabled();

    if (this.horizonStrip?.scene) {
      this.horizonStrip.setVisible(bgEnabled);
    }
    if (this.farGrid?.scene) {
      this.farGrid.setVisible(bgEnabled);
    }
    if (this.midSilhouettes?.scene) {
      this.midSilhouettes.setVisible(bgEnabled);
    }
    if (!bgEnabled) {
      this.gridPulseTween?.stop();
      this.gridPulseTween = undefined;
    }

    this.player.setParticlesEnabled(particlesEnabled);
    if (!particlesEnabled && this.worldFxEmitter?.scene) {
      this.worldFxEmitter.stop();
    }
    if (!this.settingsManager.isScreenShakeEnabled()) {
      this.camDipY = 0;
      this.cameras?.main?.setScroll(0, 0);
    }
  }

  private emitWorldFx(x: number, y: number, tint: number, count: number): void {
    if (!this.settingsManager.isParticleEffectsEnabled() || !this.worldFxEmitter?.scene) {
      return;
    }
    this.worldFxEmitter.setParticleTint(tint);
    this.worldFxEmitter.emitParticleAt(x, y, count);
  }

  private shakeCamera(durationMs: number, intensity: number): void {
    if (!this.settingsManager.isScreenShakeEnabled()) {
      return;
    }
    this.cameras?.main?.shake(durationMs, intensity);
  }

  private handleDimensionChanged(event: DimensionChangeEvent): void {
    this.applyDimensionState(event.current, true, event.previous, event.transitionDurationMs);
  }

  private applyDimensionState(
    current: Dimension,
    animate: boolean,
    previous: Dimension = current,
    durationMs: number = DIMENSION_CONFIG.TRANSITION_DURATION_MS
  ): void {
    const palette = DIMENSION_PALETTES[current];

    this.obstacleSpawner.setActiveDimension(current);

    this.farGrid.setTexture(
      current === 'BLUE' ? TEXTURE_KEYS.BG_FAR_GRID : TEXTURE_KEYS.BG_FAR_GRID_ORANGE
    );
    this.midSilhouettes.setTexture(
      current === 'BLUE'
        ? TEXTURE_KEYS.BG_MID_SILHOUETTE
        : TEXTURE_KEYS.BG_MID_SILHOUETTE_ORANGE
    );
    this.horizonStrip.setFillStyle(palette.horizon, 0.55);
    this.pitAbyss.setFillStyle(current === 'BLUE' ? 0x03060e : 0x0e0603, 0.72);
    this.pitRimGlow.setFillStyle(palette.groundEdge, 0.16);

    this.dimensionLabel.setText(`DIMENSION: ${current}`);
    this.dimensionLabel.setColor(palette.accentHex);

    if (!animate) {
      this.cameras.main.setBackgroundColor(palette.backgroundHex);
      return;
    }

    this.player.onDimensionSwitch(current);
    this.playTransitionEffect(previous, current, durationMs);
  }

  private playTransitionEffect(
    _previous: Dimension,
    current: Dimension,
    durationMs: number
  ): void {
    const camColor = this.cameras.main.backgroundColor;
    const fromColor = new Phaser.Display.Color(camColor.red, camColor.green, camColor.blue);
    const toColor = Phaser.Display.Color.ValueToColor(
      DIMENSION_PALETTES[current].background
    );

    this.bgTween?.stop();
    const tweenState = { progress: 0 };
    this.bgTween = this.tweens.add({
      targets: tweenState,
      progress: 1,
      duration: durationMs,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        const interpolated = Phaser.Display.Color.Interpolate.ColorWithColor(
          fromColor,
          toColor,
          100,
          Math.round(tweenState.progress * 100)
        );
        this.cameras.main.setBackgroundColor(
          Phaser.Display.Color.GetColor(interpolated.r, interpolated.g, interpolated.b)
        );
      },
    });

    this.gridPulseTween?.stop();
    if (this.settingsManager.isBackgroundEffectsEnabled() && this.farGrid.scene) {
      this.farGrid.setAlpha(0.88);
      this.gridPulseTween = this.tweens.add({
        targets: this.farGrid,
        alpha: 0.65,
        duration: durationMs + 50,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.gridPulseTween = undefined;
        },
      });
    } else {
      this.gridPulseTween = undefined;
    }

    this.playScreenFlash(DIMENSION_PALETTES[current].transitionTint, 0.2, durationMs);
  }

  private playScreenFlash(color: number, alpha: number, durationMs: number): void {
    if (!this.transitionOverlay?.scene) {
      return;
    }
    this.overlayTween?.stop();
    this.transitionOverlay.setFillStyle(color, alpha);
    this.transitionOverlay.setAlpha(1);
    this.overlayTween = this.tweens.add({
      targets: this.transitionOverlay,
      alpha: 0,
      duration: durationMs,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.overlayTween = undefined;
      },
    });
  }

  private handleHazardOverlap: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (
    _playerObj,
    hazardObj
  ) => {
    if (this.runState !== 'PLAYING') {
      return;
    }

    const hazard = hazardObj as DimensionHazard;
    if (!hazard.isDimensionActive() || this.absorbedShieldHazards.has(hazard)) {
      return;
    }

    const outcome = this.buffManager.onHazardCollision();
    if (outcome === 'IMMUNE') {
      return;
    }

    if (outcome === 'SHIELD_ABSORBED') {
      this.absorbedShieldHazards.add(hazard);
      this.player.playShieldBreakEffect();
      this.shakeCamera(95, 0.0032);
      this.playScreenFlash(0x29b6ff, 0.2, 130);
      this.spawnPickupFeedback('SHIELD CONSUMED', '#29b6ff');
      this.syncPlayerBuffVisuals();
      this.updateHeartsAndBuffHud();
      return;
    }

    this.handleFatalTrigger();
  };

  private handleCollectibleOverlap: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (
    _playerObj,
    collectibleObj
  ) => {
    if (this.runState !== 'PLAYING') {
      return;
    }

    const collectible = collectibleObj as Collectible;
    if (!collectible.tryCollect()) {
      return;
    }

    const type = collectible.getCollectibleType();

    if (type === 'HEART') {
      const added = this.heartInventory.addHeart();
      this.player.playHeartPickupEffect();
      this.playScreenFlash(0xff5c8a, 0.14, 150);
      this.spawnPickupFeedback(
        added
          ? `+1 HEART (${this.heartInventory.getCount()}/${HEART_CONFIG.MAX_HEARTS})`
          : `HEARTS FULL (${HEART_CONFIG.MAX_HEARTS}/${HEART_CONFIG.MAX_HEARTS})`,
        '#ff5c8a'
      );
      this.updateHeartsAndBuffHud();
      return;
    }

    const outcome = this.buffManager.applyCollectible(type);
    this.handleAppliedBuffOutcome(outcome);
  };

  private handleAppliedBuffOutcome(outcome: AppliedBuffOutcome): void {
    const colorMap: Record<ActiveBuffType, { hex: string; tint: number }> = {
      SHIELD: { hex: '#29b6ff', tint: 0x29b6ff },
      INVINCIBILITY: { hex: '#ffe600', tint: 0xffe600 },
      MULTIPLIER_2X: { hex: '#ffd54f', tint: 0xffd54f },
      WINGS: { hex: '#64ffda', tint: 0x64ffda },
    };

    const style = colorMap[outcome.resolvedType];
    this.player.emitBurstTint(style.tint, outcome.resolvedType === 'INVINCIBILITY' ? 16 : 12);
    if (outcome.resolvedType === 'SHIELD') {
      this.player.playShieldActivateEffect();
    } else if (outcome.resolvedType === 'MULTIPLIER_2X') {
      this.player.playMultiplierActivateEffect();
    } else {
      this.player.playPulseRing(style.tint, 0.65, 1.55, 200, 0.16);
    }
    this.playScreenFlash(
      style.tint,
      outcome.resolvedType === 'INVINCIBILITY' ? 0.16 : 0.1,
      140
    );
    this.buffHud.pulseActivation();
    this.spawnPickupFeedback(this.formatBuffNotification(outcome), style.hex);

    this.syncGapProtectionSupport();
    this.syncPlayerBuffVisuals();
    this.updateHeartsAndBuffHud();
  }

  private isGapProtectionColliderActive(): boolean {
    return (
      this.runState === 'PLAYING' &&
      !this.player.isDead() &&
      this.player.y <= WORLD_CONFIG.GROUND_Y + 2 &&
      this.buffManager.isGapProtectionActive()
    );
  }

  private syncGapProtectionSupport(): void {
    const body = this.gapProtectionZone?.body as Phaser.Physics.Arcade.Body | undefined;
    if (body) {
      body.enable = this.isGapProtectionColliderActive();
    }
  }

  private formatBuffNotification(outcome: AppliedBuffOutcome): string {
    const shortName = (buff: ActiveBuffType): string => {
      switch (buff) {
        case 'SHIELD':
          return 'SHIELD';
        case 'INVINCIBILITY':
          return 'INVINCIBILITY';
        case 'MULTIPLIER_2X':
          return '2X';
        case 'WINGS':
          return 'WINGS';
      }
    };

    if (outcome.replacedBuff) {
      const prefix = outcome.wasMystery ? 'MYSTERY REPLACED' : 'BUFF REPLACED';
      return `${prefix}: ${shortName(outcome.replacedBuff)} -> ${shortName(outcome.resolvedType)}`;
    }

    if (outcome.wasMystery) {
      return outcome.wasRefreshed && (outcome.resolvedType === 'INVINCIBILITY' || outcome.resolvedType === 'MULTIPLIER_2X')
        ? `MYSTERY -> ${shortName(outcome.resolvedType)} REFRESHED`
        : `MYSTERY -> ${shortName(outcome.resolvedType)}`;
    }

    if (outcome.wasRefreshed) {
      if (outcome.resolvedType === 'INVINCIBILITY') return 'INVINCIBILITY REFRESHED (6s)';
      if (outcome.resolvedType === 'MULTIPLIER_2X') return '2X REFRESHED (12s)';
      if (outcome.resolvedType === 'SHIELD') return 'SHIELD READY';
      return 'WINGS READY';
    }

    switch (outcome.resolvedType) {
      case 'SHIELD':
        return 'SHIELD ACQUIRED';
      case 'INVINCIBILITY':
        return 'INVINCIBILITY ACTIVATED';
      case 'MULTIPLIER_2X':
        return '2X ACTIVATED';
      case 'WINGS':
        return 'WINGS READY';
    }
  }

  private syncPlayerBuffVisuals(): void {
    this.player.syncBuffVisuals({
      activeBuff: this.buffManager.getActiveBuff(),
      invincibilityRemainingMs: this.buffManager.getInvincibilityRemainingMs(),
      invincibilityPendingExpiration: this.buffManager.isInvincibilityPendingExpiration(),
      reviveProtectionRemainingMs: this.buffManager.getReviveProtectionRemainingMs(),
    });
  }

  private handleFatalTrigger(): void {
    if (this.runState !== 'PLAYING') {
      return;
    }

    this.dimensionManager.setSwitchingEnabled(false);
    this.player.freezeOnDeath();
    this.player.playDeathImpactEffect();
    this.syncGapProtectionSupport();

    this.camDipY = 0;
    this.cameras.main.setScroll(0, 0);
    this.shakeCamera(170, 0.007);
    this.bgTween?.stop();
    this.gridPulseTween?.stop();
    this.playScreenFlash(0xff5c77, 0.26, 175);

    if (this.heartInventory.canRevive()) {
      this.runState = 'REVIVAL_PROMPT';
      this.promptEnteredAtMs = this.time.now;
      this.setGameplayHudVisible(false);
      this.revivalOverlay.show({
        currentDistance: this.scoreManager.getDistanceMetres(),
        heartsRemaining: this.heartInventory.getCount(),
        multiplierRemainingMs: this.buffManager.getMultiplier2xRemainingMs(),
      });
      return;
    }

    this.enterGameOver();
  }

  private reviveRun(): void {
    if (this.runState !== 'REVIVAL_PROMPT') {
      return;
    }

    if (!this.heartInventory.consumeHeart()) {
      this.revivalOverlay.hide();
      this.enterGameOver();
      return;
    }

    const safeY = this.obstacleSpawner.ensureSafeSurfaceForRevival(
      PLAYER_CONFIG.START_X,
      PLAYER_CONFIG.WIDTH / 2,
      PLAYER_CONFIG.HEIGHT / 2
    );

    this.absorbedShieldHazards = new WeakSet<DimensionHazard>();
    this.clearedHazardSparks = new WeakSet<DimensionHazard>();
    this.buffManager.prepareForRevive();

    this.camDipY = 0;
    this.cameras.main.setScroll(0, 0);
    this.player.reviveAt(PLAYER_CONFIG.START_X, safeY);
    this.syncGapProtectionSupport();
    this.syncPlayerBuffVisuals();
    this.player.emitBurstTint(0xffffff, 18);
    this.playScreenFlash(0xffffff, 0.18, 160);

    this.revivalOverlay.hide();
    this.setGameplayHudVisible(true);
    this.lastHeartsSignature = '';
    this.updateHeartsAndBuffHud();
    this.spawnPickupFeedback('REVIVED! 3s PROTECTION', '#ffffff');

    this.dimensionManager.setSwitchingEnabled(true);
    this.runState = 'PLAYING';
  }

  private endRunFromPrompt(): void {
    if (this.runState !== 'REVIVAL_PROMPT') {
      return;
    }
    this.revivalOverlay.hide();
    this.enterGameOver();
  }

  private enterGameOver(): void {
    if (this.runState === 'GAME_OVER') {
      return;
    }

    this.runState = 'GAME_OVER';
    this.gameOverAtMs = this.time.now;

    const finalScore = this.scoreManager.commitFinalScore();
    this.setGameplayHudVisible(false);
    this.gameOverOverlay.show(finalScore, {
      durationMs: this.runElapsedMs,
      peakSpeed: this.peakSpeedPx,
      phase: this.difficultyManager.getPhase(),
      heartsRemaining: this.heartInventory.getCount(),
    });
  }

  private setGameplayHudVisible(visible: boolean): void {
    this.dimensionLabel.setVisible(visible);
    this.controlsHintText.setVisible(visible);
    this.heartsHudText.setVisible(visible);
    this.phaseHudText.setVisible(visible);
    this.distanceText.setVisible(visible);
    this.bestDistanceText.setVisible(visible);
    this.pauseButtonBg.setVisible(visible);
    this.pauseButtonText.setVisible(visible);
    if (this.pauseButtonBg.scene) {
      if (visible && this.runState === 'PLAYING') {
        this.pauseButtonBg.setInteractive({ useHandCursor: true });
      } else {
        this.pauseButtonBg.disableInteractive();
      }
    }
    this.buffHud.setVisible(visible);
    if (visible) {
      this.updatePhaseHud();
      this.updateHeartsAndBuffHud();
    }
    this.spawnerDebugText?.setVisible(visible);
  }

  private getPhaseColorHex(phase: DifficultyPhase): string {
    switch (phase) {
      case 'LEARNING':
        return '#7beeff';
      case 'BUILDING':
        return '#64ffda';
      case 'CHALLENGING':
        return '#ffd54f';
      case 'MASTERY':
        return '#ff9d2e';
    }
  }

  private syncDifficultyFromDistance(
    allowDecrease: boolean,
    notifyOnPhaseChange: boolean
  ): void {
    const transition = this.difficultyManager.updateFromDistance(
      this.scoreManager.getActualWorldDistanceMetres(),
      allowDecrease
    );
    const speed = this.difficultyManager.getScrollSpeed();
    this.peakSpeedPx = Math.max(this.peakSpeedPx, speed);
    this.player.setMoveSpeed(speed);
    this.obstacleSpawner.setScrollSpeed(speed);

    if (transition.phaseChanged || this.lastDisplayedPhase === '') {
      this.updatePhaseHud();
    }

    if (notifyOnPhaseChange && transition.phaseChanged) {
      this.spawnPickupFeedback(
        `PHASE: ${transition.currentPhase}`,
        this.getPhaseColorHex(transition.currentPhase)
      );
    }
  }

  private updatePhaseHud(): void {
    const phase = this.difficultyManager.getPhase();
    if (phase === this.lastDisplayedPhase) {
      return;
    }
    const hadPrevious = this.lastDisplayedPhase !== '';
    this.lastDisplayedPhase = phase;
    this.phaseHudText.setText(`PHASE: ${phase}`);
    this.phaseHudText.setColor(this.getPhaseColorHex(phase));
    if (hadPrevious && this.phaseHudText.scene) {
      this.phasePulseTween?.stop();
      this.phaseHudText.setScale(1.16);
      this.phasePulseTween = this.tweens.add({
        targets: this.phaseHudText,
        scale: 1,
        duration: 200,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          this.phasePulseTween = undefined;
        },
      });
    }
  }

  private spawnPickupFeedback(message: string, colorHex: string): void {
    this.activeToastTween?.stop();
    this.activeToast?.destroy();

    const toast = this.add
      .text(GAME_CONFIG.WIDTH / 2, 74, message, {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: colorHex,
        backgroundColor: '#070d1ee6',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5)
      .setScale(0.92)
      .setScrollFactor(0)
      .setDepth(24);
    this.activeToast = toast;

    this.activeToastTween = this.tweens.add({
      targets: toast,
      y: 52,
      scale: 1,
      alpha: 0,
      duration: 1180,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        toast.destroy();
        if (this.activeToast === toast) {
          this.activeToast = undefined;
          this.activeToastTween = undefined;
        }
      },
    });
  }

  private updateHeartsAndBuffHud(): void {
    const hearts = this.heartInventory.getCount();
    const heartsSig = String(hearts);
    if (heartsSig !== this.lastHeartsSignature) {
      const hadPrevious = this.lastHeartsSignature !== '';
      this.lastHeartsSignature = heartsSig;
      const filled = '♥'.repeat(hearts);
      const empty = '·'.repeat(HEART_CONFIG.MAX_HEARTS - hearts);
      this.heartsHudText.setText(
        `HEARTS: [${filled}${empty}] ${hearts}/${HEART_CONFIG.MAX_HEARTS}`
      );
      this.heartsHudText.setColor(hearts > 0 ? '#ff5c8a' : COLORS.HUD_MUTED);
      if (hadPrevious && this.heartsHudText.scene) {
        this.hudPulseTween?.stop();
        this.heartsHudText.setScale(1.14);
        this.hudPulseTween = this.tweens.add({
          targets: this.heartsHudText,
          scale: 1,
          duration: 180,
          ease: 'Cubic.easeOut',
          onComplete: () => {
            this.hudPulseTween = undefined;
          },
        });
      }
    }

    this.buffHud.sync(this.buffManager);
  }

  private scrollWorld(deltaSeconds: number): void {
    const worldSpeed = this.player.getSpeed();

    this.farGrid.tilePositionX +=
      worldSpeed * WORLD_CONFIG.PARALLAX_FAR_SPEED_FACTOR * deltaSeconds;
    this.midSilhouettes.tilePositionX +=
      worldSpeed * WORLD_CONFIG.PARALLAX_MID_SPEED_FACTOR * deltaSeconds;
  }

  private updateScoreHud(): void {
    const metres = this.scoreManager.getDistanceMetres();
    if (metres === this.lastDisplayedDistance) {
      return;
    }

    this.lastDisplayedDistance = metres;
    this.distanceText.setText(`${metres} m`);

    if (this.initialStoredBest > 0 && metres > this.initialStoredBest) {
      if (!this.brokeBestMidRun) {
        this.brokeBestMidRun = true;
        this.bestDistanceText.setColor('#ffd54f');
        this.spawnPickupFeedback('NEW BEST DISTANCE!', '#ffd54f');
      }
      this.bestDistanceText.setText(`NEW BEST: ${metres} m`);
    }
  }

  private updateSpawnerDebugHud(): void {
    if (!this.spawnerDebugText) {
      return;
    }

    const info = this.obstacleSpawner.getDebugInfo();
    const signature = `${info.currentPatternId}|${info.activePlatforms}|${info.activeHazards}`;
    if (signature === this.lastDebugSignature) {
      return;
    }
    this.lastDebugSignature = signature;

    this.spawnerDebugText.setText(
      `PAT: ${info.currentPatternId} | PLT: ${info.activePlatforms} | HAZ: ${info.activeHazards} | SPAWN_X: ${info.nextSpawnX}`
    );
  }

  private handleShutdown(): void {
    if (this.hasShutdown) {
      return;
    }
    this.hasShutdown = true;
    this.sceneGeneration += 1;

    this.unsubscribeDimension?.();
    this.unsubscribeDimension = undefined;
    this.dimensionManager.destroy();
    this.unsubscribeSettings?.();
    this.unsubscribeSettings = undefined;
    this.settingsManager?.destroy();

    if (
      this.windowBlurHandler &&
      typeof window !== 'undefined' &&
      typeof window.removeEventListener === 'function'
    ) {
      window.removeEventListener('blur', this.windowBlurHandler);
    }
    this.windowBlurHandler = undefined;
    if (
      this.visibilityChangeHandler &&
      typeof document !== 'undefined' &&
      typeof document.removeEventListener === 'function'
    ) {
      document.removeEventListener('visibilitychange', this.visibilityChangeHandler);
    }
    this.visibilityChangeHandler = undefined;

    if (this.pauseButtonBg?.scene) {
      this.pauseButtonBg.off('pointerover', this.handlePauseButtonOver, this);
      this.pauseButtonBg.off('pointerout', this.handlePauseButtonOut, this);
      this.pauseButtonBg.off('pointerdown', this.handlePauseButtonDown, this);
      this.pauseButtonBg.off('pointerup', this.handlePauseButtonUp, this);
      this.pauseButtonBg.disableInteractive();
    }

    this.obstacleSpawner.destroy();
    if (this.worldFxEmitter?.scene) {
      this.worldFxEmitter.stop();
      this.worldFxEmitter.destroy();
    }
    if (this.pitRimGlow?.scene) {
      this.pitRimGlow.destroy();
    }
    if (this.gapProtectionZone?.scene) {
      this.gapProtectionZone.destroy();
    }
    if (this.groundGroup.scene) {
      this.groundGroup.destroy(true);
    }
    if (this.platformGroup.scene) {
      this.platformGroup.destroy(true);
    }
    if (this.hazardGroup.scene) {
      this.hazardGroup.destroy(true);
    }
    if (this.collectibleGroup.scene) {
      this.collectibleGroup.destroy(true);
    }
    this.pauseOverlay.destroy();
    this.revivalOverlay.destroy();
    this.gameOverOverlay.destroy();
    this.buffHud.destroy();
    this.buffManager.destroy();
    this.activeToastTween?.stop();
    this.activeToastTween = undefined;
    this.activeToast?.destroy();
    this.activeToast = undefined;
    if (import.meta.env.DEV) {
      this.testingMode?.destroy();
      this.testingMode = undefined;
    }

    this.gridPulseTween?.stop();
    this.hudPulseTween?.stop();
    this.phasePulseTween?.stop();
    this.tweens.killAll();
    this.bgTween = undefined;
    this.overlayTween = undefined;
    this.gridPulseTween = undefined;
    this.hudPulseTween = undefined;
    this.phasePulseTween = undefined;
    this.cameras?.main?.setScroll(0, 0);
    this.cameras?.main?.resetFX();

    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.off('keydown-SPACE', this.handleSpaceKeyDown, this);
      keyboard.off('keydown-ENTER', this.handleEnterKeyDown, this);
      keyboard.off('keydown-SHIFT', this.handleSwitchKeyDown, this);
      keyboard.off('keydown-E', this.handleSwitchKeyDown, this);
      keyboard.off('keydown-R', this.handleReviveKeyDown, this);
      keyboard.off('keydown-X', this.handleEndRunKeyDown, this);
      keyboard.off('keydown-ESC', this.handleEscKeyDown, this);
      keyboard.off('keydown-P', this.handlePauseKeyDown, this);
      keyboard.removeCapture([
        Phaser.Input.Keyboard.KeyCodes.SPACE,
        Phaser.Input.Keyboard.KeyCodes.ENTER,
        Phaser.Input.Keyboard.KeyCodes.SHIFT,
        Phaser.Input.Keyboard.KeyCodes.E,
        Phaser.Input.Keyboard.KeyCodes.R,
        Phaser.Input.Keyboard.KeyCodes.X,
        Phaser.Input.Keyboard.KeyCodes.ESC,
        Phaser.Input.Keyboard.KeyCodes.P,
      ]);
      if (this.jumpKey) {
        keyboard.removeKey(this.jumpKey, true);
        this.jumpKey = undefined;
      }
      if (this.enterKey) {
        keyboard.removeKey(this.enterKey, true);
        this.enterKey = undefined;
      }
      if (this.shiftKey) {
        keyboard.removeKey(this.shiftKey, true);
        this.shiftKey = undefined;
      }
      if (this.altSwitchKey) {
        keyboard.removeKey(this.altSwitchKey, true);
        this.altSwitchKey = undefined;
      }
      if (this.reviveKey) {
        keyboard.removeKey(this.reviveKey, true);
        this.reviveKey = undefined;
      }
      if (this.endRunKey) {
        keyboard.removeKey(this.endRunKey, true);
        this.endRunKey = undefined;
      }
      if (this.escKey) {
        keyboard.removeKey(this.escKey, true);
        this.escKey = undefined;
      }
      if (this.pauseKey) {
        keyboard.removeKey(this.pauseKey, true);
        this.pauseKey = undefined;
      }
    }
  }
}
