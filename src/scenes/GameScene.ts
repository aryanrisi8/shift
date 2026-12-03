import Phaser from 'phaser';
import {
  BUFF_CONFIG,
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
  type Dimension,
} from '../config/constants';
import { Collectible } from '../entities/Collectible';
import { DimensionHazard } from '../entities/DimensionHazard';
import { Player } from '../entities/Player';
import { BuffManager, type AppliedBuffOutcome } from '../systems/BuffManager';
import {
  DimensionManager,
  type DimensionChangeEvent,
} from '../systems/DimensionManager';
import { HeartInventory } from '../systems/HeartInventory';
import { ObstacleSpawner } from '../systems/ObstacleSpawner';
import { PatternGenerator } from '../systems/PatternGenerator';
import { ScoreManager } from '../systems/ScoreManager';
import { BuffHud } from '../ui/BuffHud';
import { GameOverOverlay } from '../ui/GameOverOverlay';
import { RevivalOverlay } from '../ui/RevivalOverlay';
import type { TestingModeController } from '../dev/TestingMode';

type RunState = 'PLAYING' | 'REVIVAL_PROMPT' | 'GAME_OVER';

export class GameScene extends Phaser.Scene {
  private dimensionManager!: DimensionManager;
  private patternGenerator!: PatternGenerator;
  private obstacleSpawner!: ObstacleSpawner;
  private scoreManager!: ScoreManager;
  private buffManager!: BuffManager;
  private heartInventory!: HeartInventory;
  private revivalOverlay!: RevivalOverlay;
  private gameOverOverlay!: GameOverOverlay;
  private unsubscribeDimension?: () => void;

  private player!: Player;
  private horizonStrip!: Phaser.GameObjects.Rectangle;
  private pitAbyss!: Phaser.GameObjects.Rectangle;
  private farGrid!: Phaser.GameObjects.TileSprite;
  private midSilhouettes!: Phaser.GameObjects.TileSprite;
  private transitionOverlay!: Phaser.GameObjects.Rectangle;

  private groundGroup!: Phaser.GameObjects.Group;
  private platformGroup!: Phaser.GameObjects.Group;
  private hazardGroup!: Phaser.GameObjects.Group;
  private collectibleGroup!: Phaser.GameObjects.Group;

  private dimensionLabel!: Phaser.GameObjects.Text;
  private controlsHintText!: Phaser.GameObjects.Text;
  private heartsHudText!: Phaser.GameObjects.Text;
  private distanceText!: Phaser.GameObjects.Text;
  private bestDistanceText!: Phaser.GameObjects.Text;
  private buffHud!: BuffHud;
  private spawnerDebugText?: Phaser.GameObjects.Text;
  private activeToast?: Phaser.GameObjects.Text;
  private activeToastTween?: Phaser.Tweens.Tween;

  private lastDebugSignature = '';
  private lastDisplayedDistance = -1;
  private lastHeartsSignature = '';

  private absorbedShieldHazards = new WeakSet<DimensionHazard>();

  private runState: RunState = 'PLAYING';
  private isRestarting = false;
  private hasShutdown = false;
  private promptEnteredAtMs = -Infinity;
  private gameOverAtMs = -Infinity;

  private jumpKey?: Phaser.Input.Keyboard.Key;
  private enterKey?: Phaser.Input.Keyboard.Key;
  private shiftKey?: Phaser.Input.Keyboard.Key;
  private altSwitchKey?: Phaser.Input.Keyboard.Key;
  private reviveKey?: Phaser.Input.Keyboard.Key;
  private endRunKey?: Phaser.Input.Keyboard.Key;
  private escKey?: Phaser.Input.Keyboard.Key;

  private bgTween?: Phaser.Tweens.Tween;
  private overlayTween?: Phaser.Tweens.Tween;
  private testingMode?: TestingModeController;

  constructor() {
    super({ key: SCENE_KEYS.GAME });
  }

  public create(): void {
    this.runState = 'PLAYING';
    this.isRestarting = false;
    this.hasShutdown = false;
    this.promptEnteredAtMs = -Infinity;
    this.gameOverAtMs = -Infinity;
    this.lastDebugSignature = '';
    this.lastDisplayedDistance = -1;
    this.lastHeartsSignature = '';
    this.absorbedShieldHazards = new WeakSet<DimensionHazard>();

    this.dimensionManager = new DimensionManager(DIMENSION_CONFIG.INITIAL_DIMENSION);
    this.scoreManager = new ScoreManager();
    this.buffManager = new BuffManager();
    this.heartInventory = new HeartInventory();

    this.createEnvironment();
    this.createPlayerAndPhysics();
    this.createObstacleSystem();
    this.createTransitionOverlay();
    this.createHud();
    this.revivalOverlay = new RevivalOverlay(
      this,
      () => this.reviveRun(),
      () => this.endRunFromPrompt()
    );
    this.gameOverOverlay = new GameOverOverlay(this, () => this.restartRun());
    this.createInput();

    this.applyDimensionState(this.dimensionManager.getActiveDimension(), false);
    this.unsubscribeDimension = this.dimensionManager.subscribe((event) => {
      this.handleDimensionChanged(event);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);

    if (import.meta.env.DEV) {
      void import('../dev/TestingMode').then(({ mountTestingMode }) => {
        if (this.hasShutdown) {
          return;
        }
        this.testingMode = mountTestingMode({
          getRunState: () => this.runState,
          getDimension: () => this.dimensionManager.getActiveDimension(),
          player: this.player,
          obstacleSpawner: this.obstacleSpawner,
          scoreManager: this.scoreManager,
          buffManager: this.buffManager,
          heartInventory: this.heartInventory,
          applyBuffOutcome: (outcome) => this.handleAppliedBuffOutcome(outcome),
          triggerFatal: () => this.handleFatalTrigger(),
          reviveRun: () => this.reviveRun(),
          endRunFromPrompt: () => this.endRunFromPrompt(),
          syncHud: () => {
            this.lastDisplayedDistance = -1;
            this.lastHeartsSignature = '';
            this.updateScoreHud();
            this.updateHeartsAndBuffHud();
            this.syncPlayerBuffVisuals();
          },
        });
      });
    }
  }

  public override update(_time: number, delta: number): void {
    if (import.meta.env.DEV) {
      this.testingMode?.update();
    }

    if (this.runState !== 'PLAYING') {
      return;
    }

    const deltaSeconds = Math.min(delta / 1000, 0.05);
    const deltaMs = deltaSeconds * 1000;

    this.dimensionManager.update(deltaMs);
    this.buffManager.update(deltaMs);

    this.scrollWorld(deltaSeconds);
    this.obstacleSpawner.update(deltaSeconds);

    this.scoreManager.addDistancePixels(
      this.player.getSpeed() * deltaSeconds * this.buffManager.getScoreMultiplier()
    );
    this.updateScoreHud();
    this.updateHeartsAndBuffHud();

    // Trigger Wings emergency rescue before falling to the fatal gap boundary.
    const wingsTriggerY = WORLD_CONFIG.GROUND_Y + BUFF_CONFIG.WINGS_RESCUE_TRIGGER_DEPTH_PX;
    if (
      !this.player.isWingsRescuing() &&
      this.player.y >= wingsTriggerY &&
      this.buffManager.consumeWingsForRescue()
    ) {
      this.player.startWingsRescue();
      this.spawnPickupFeedback('WINGS RESCUE!', '#64ffda');
      this.updateHeartsAndBuffHud();
    }

    if (this.player.isWingsGlidePhase()) {
      const elapsed = this.player.getWingsRescueElapsedMs();
      const hasSafeGround = this.obstacleSpawner.hasSafeWingsLandingGround(
        this.player.x,
        PLAYER_CONFIG.WIDTH / 2
      );
      if (
        elapsed >= BUFF_CONFIG.WINGS_RESCUE_MIN_GLIDE_MS &&
        (hasSafeGround || elapsed >= BUFF_CONFIG.WINGS_RESCUE_MAX_MS)
      ) {
        if (!hasSafeGround) {
          this.obstacleSpawner.ensureSafeSurfaceForRevival(
            this.player.x,
            PLAYER_CONFIG.WIDTH / 2,
            PLAYER_CONFIG.HEIGHT / 2
          );
        }
        this.player.transitionWingsRescueToLanding();
      }
    }

    this.syncPlayerBuffVisuals();
    this.player.update(deltaSeconds);

    if (
      !this.player.isWingsGlidePhase() &&
      this.player.y - PLAYER_CONFIG.HEIGHT / 2 > WORLD_CONFIG.FALL_DEATH_Y
    ) {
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
  }

  private createPlayerAndPhysics(): void {
    const startY = WORLD_CONFIG.GROUND_Y - PLAYER_CONFIG.HEIGHT / 2;
    this.player = new Player(this, PLAYER_CONFIG.START_X, startY);

    this.groundGroup = this.add.group();
    this.platformGroup = this.add.group();
    this.hazardGroup = this.add.group();
    this.collectibleGroup = this.add.group();

    this.physics.add.collider(
      this.player,
      this.groundGroup,
      undefined,
      () => !this.player.isWingsGlidePhase(),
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
    this.patternGenerator = new PatternGenerator();
    this.obstacleSpawner = new ObstacleSpawner(
      this,
      this.patternGenerator,
      this.platformGroup,
      this.hazardGroup,
      this.dimensionManager.getActiveDimension(),
      this.player.getSpeed(),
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
      .setDepth(20);

    this.controlsHintText = this.add
      .text(18, 35, 'SPACE : JUMP   |   SHIFT / E : SWITCH', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLORS.HUD_MUTED,
      })
      .setDepth(20)
      .setAlpha(0.95);

    this.heartsHudText = this.add
      .text(18, 56, '', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ff5c8a',
      })
      .setDepth(20);

    this.distanceText = this.add
      .text(GAME_CONFIG.WIDTH - 18, 12, '0 m', {
        fontFamily: 'monospace',
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(1, 0)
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
      .setDepth(20);

    this.buffHud = new BuffHud(this);

    this.updateScoreHud();
    this.updateHeartsAndBuffHud();

    if (import.meta.env.DEV) {
      this.spawnerDebugText = this.add
        .text(18, GAME_CONFIG.HEIGHT - 22, '', {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: COLORS.HUD_MUTED,
        })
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
    ]);

    this.jumpKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.enterKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.shiftKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.altSwitchKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.reviveKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    this.endRunKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this.escKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);

    keyboard.on('keydown-SPACE', this.handleSpaceKeyDown, this);
    keyboard.on('keydown-ENTER', this.handleEnterKeyDown, this);
    keyboard.on('keydown-SHIFT', this.handleSwitchKeyDown, this);
    keyboard.on('keydown-E', this.handleSwitchKeyDown, this);
    keyboard.on('keydown-R', this.handleReviveKeyDown, this);
    keyboard.on('keydown-X', this.handleEndRunKeyDown, this);
    keyboard.on('keydown-ESC', this.handleEndRunKeyDown, this);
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
    if (this.isRestarting) {
      return;
    }

    this.isRestarting = true;
    this.scene.restart();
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

    this.overlayTween?.stop();
    this.transitionOverlay.setFillStyle(DIMENSION_PALETTES[current].transitionTint, 0.2);
    this.transitionOverlay.setAlpha(1);
    this.overlayTween = this.tweens.add({
      targets: this.transitionOverlay,
      alpha: 0,
      duration: durationMs,
      ease: 'Quad.easeOut',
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
      this.player.emitBurstTint(0xff2e63, 14);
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
    this.spawnPickupFeedback(this.formatBuffNotification(outcome), style.hex);

    this.syncPlayerBuffVisuals();
    this.updateHeartsAndBuffHud();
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
      reviveProtectionRemainingMs: this.buffManager.getReviveProtectionRemainingMs(),
    });
  }

  private handleFatalTrigger(): void {
    if (this.runState !== 'PLAYING') {
      return;
    }

    this.dimensionManager.setSwitchingEnabled(false);
    this.player.freezeOnDeath();

    this.bgTween?.stop();
    this.overlayTween?.stop();
    this.transitionOverlay.setAlpha(0);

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
    this.buffManager.prepareForRevive();

    this.player.reviveAt(PLAYER_CONFIG.START_X, safeY);
    this.syncPlayerBuffVisuals();
    this.player.emitBurstTint(0xffffff, 18);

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
    this.gameOverOverlay.show(finalScore);
  }

  private setGameplayHudVisible(visible: boolean): void {
    this.dimensionLabel.setVisible(visible);
    this.controlsHintText.setVisible(visible);
    this.heartsHudText.setVisible(visible);
    this.distanceText.setVisible(visible);
    this.bestDistanceText.setVisible(visible);
    this.buffHud.setVisible(visible);
    if (visible) {
      this.updateHeartsAndBuffHud();
    }
    this.spawnerDebugText?.setVisible(visible);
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
        padding: { x: 8, y: 3 },
      })
      .setOrigin(0.5)
      .setDepth(24);
    this.activeToast = toast;

    this.activeToastTween = this.tweens.add({
      targets: toast,
      y: 54,
      alpha: 0,
      duration: 1150,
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
      this.lastHeartsSignature = heartsSig;
      const filled = '♥'.repeat(hearts);
      const empty = '·'.repeat(HEART_CONFIG.MAX_HEARTS - hearts);
      this.heartsHudText.setText(
        `HEARTS: [${filled}${empty}] ${hearts}/${HEART_CONFIG.MAX_HEARTS}`
      );
      this.heartsHudText.setColor(hearts > 0 ? '#ff5c8a' : COLORS.HUD_MUTED);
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

    this.unsubscribeDimension?.();
    this.unsubscribeDimension = undefined;
    this.dimensionManager.destroy();

    this.obstacleSpawner.destroy();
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

    this.tweens.killAll();
    this.bgTween = undefined;
    this.overlayTween = undefined;

    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.off('keydown-SPACE', this.handleSpaceKeyDown, this);
      keyboard.off('keydown-ENTER', this.handleEnterKeyDown, this);
      keyboard.off('keydown-SHIFT', this.handleSwitchKeyDown, this);
      keyboard.off('keydown-E', this.handleSwitchKeyDown, this);
      keyboard.off('keydown-R', this.handleReviveKeyDown, this);
      keyboard.off('keydown-X', this.handleEndRunKeyDown, this);
      keyboard.off('keydown-ESC', this.handleEndRunKeyDown, this);
      keyboard.removeCapture([
        Phaser.Input.Keyboard.KeyCodes.SPACE,
        Phaser.Input.Keyboard.KeyCodes.ENTER,
        Phaser.Input.Keyboard.KeyCodes.SHIFT,
        Phaser.Input.Keyboard.KeyCodes.E,
        Phaser.Input.Keyboard.KeyCodes.R,
        Phaser.Input.Keyboard.KeyCodes.X,
        Phaser.Input.Keyboard.KeyCodes.ESC,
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
    }
  }
}
