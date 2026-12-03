import Phaser from 'phaser';
import {
  COLORS,
  DIMENSION_CONFIG,
  DIMENSION_PALETTES,
  GAME_CONFIG,
  PLAYER_CONFIG,
  SCENE_KEYS,
  SCORE_CONFIG,
  TEXTURE_KEYS,
  WORLD_CONFIG,
  type Dimension,
} from '../config/constants';
import { DimensionHazard } from '../entities/DimensionHazard';
import { Player } from '../entities/Player';
import {
  DimensionManager,
  type DimensionChangeEvent,
} from '../systems/DimensionManager';
import { ObstacleSpawner } from '../systems/ObstacleSpawner';
import { PatternGenerator } from '../systems/PatternGenerator';
import { ScoreManager } from '../systems/ScoreManager';
import { GameOverOverlay } from '../ui/GameOverOverlay';

export class GameScene extends Phaser.Scene {
  private dimensionManager!: DimensionManager;
  private patternGenerator!: PatternGenerator;
  private obstacleSpawner!: ObstacleSpawner;
  private scoreManager!: ScoreManager;
  private gameOverOverlay!: GameOverOverlay;
  private unsubscribeDimension?: () => void;

  private player!: Player;
  private groundVisual!: Phaser.GameObjects.TileSprite;
  private horizonStrip!: Phaser.GameObjects.Rectangle;
  private farGrid!: Phaser.GameObjects.TileSprite;
  private midSilhouettes!: Phaser.GameObjects.TileSprite;
  private transitionOverlay!: Phaser.GameObjects.Rectangle;
  private groundCollider!: Phaser.GameObjects.Zone;

  private platformGroup!: Phaser.GameObjects.Group;
  private hazardGroup!: Phaser.GameObjects.Group;

  private dimensionLabel!: Phaser.GameObjects.Text;
  private controlsHintText!: Phaser.GameObjects.Text;
  private distanceText!: Phaser.GameObjects.Text;
  private bestDistanceText!: Phaser.GameObjects.Text;
  private spawnerDebugText?: Phaser.GameObjects.Text;

  private lastDebugSignature = '';
  private lastDisplayedDistance = -1;

  private isGameOver = false;
  private isRestarting = false;
  private hasShutdown = false;
  private gameOverAtMs = -Infinity;

  private jumpKey?: Phaser.Input.Keyboard.Key;
  private enterKey?: Phaser.Input.Keyboard.Key;
  private shiftKey?: Phaser.Input.Keyboard.Key;
  private altSwitchKey?: Phaser.Input.Keyboard.Key;

  private bgTween?: Phaser.Tweens.Tween;
  private overlayTween?: Phaser.Tweens.Tween;

  constructor() {
    super({ key: SCENE_KEYS.GAME });
  }

  public create(): void {
    this.isGameOver = false;
    this.isRestarting = false;
    this.hasShutdown = false;
    this.gameOverAtMs = -Infinity;
    this.lastDebugSignature = '';
    this.lastDisplayedDistance = -1;

    this.dimensionManager = new DimensionManager(DIMENSION_CONFIG.INITIAL_DIMENSION);
    this.scoreManager = new ScoreManager();

    this.createEnvironment();
    this.createGround();
    this.createPlayerAndPhysics();
    this.createObstacleSystem();
    this.createTransitionOverlay();
    this.createHud();
    this.gameOverOverlay = new GameOverOverlay(this, () => this.restartRun());
    this.createInput();

    this.applyDimensionState(this.dimensionManager.getActiveDimension(), false);
    this.unsubscribeDimension = this.dimensionManager.subscribe((event) => {
      this.handleDimensionChanged(event);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  public override update(_time: number, delta: number): void {
    if (this.isGameOver) {
      return;
    }

    const deltaSeconds = Math.min(delta / 1000, 0.05);

    this.dimensionManager.update(delta);

    this.scrollWorld(deltaSeconds);
    this.obstacleSpawner.update(deltaSeconds);
    this.scoreManager.addDistancePixels(this.player.getSpeed() * deltaSeconds);
    this.updateScoreHud();

    this.player.update(deltaSeconds);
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
      .tileSprite(0, 0, GAME_CONFIG.WIDTH, WORLD_CONFIG.GROUND_Y, TEXTURE_KEYS.BG_FAR_GRID)
      .setOrigin(0, 0)
      .setDepth(1)
      .setAlpha(0.65);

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

  private createGround(): void {
    this.groundVisual = this.add
      .tileSprite(
        0,
        WORLD_CONFIG.GROUND_Y,
        GAME_CONFIG.WIDTH,
        WORLD_CONFIG.GROUND_HEIGHT,
        TEXTURE_KEYS.GROUND_TILE
      )
      .setOrigin(0, 0)
      .setDepth(5);

    this.groundCollider = this.add.zone(
      GAME_CONFIG.WIDTH / 2,
      WORLD_CONFIG.GROUND_Y + WORLD_CONFIG.GROUND_HEIGHT / 2,
      GAME_CONFIG.WIDTH,
      WORLD_CONFIG.GROUND_HEIGHT
    );
    this.physics.add.existing(this.groundCollider, true);
  }

  private createPlayerAndPhysics(): void {
    const startY = WORLD_CONFIG.GROUND_Y - PLAYER_CONFIG.HEIGHT / 2;
    this.player = new Player(this, PLAYER_CONFIG.START_X, startY);

    this.platformGroup = this.add.group();
    this.hazardGroup = this.add.group();

    this.physics.add.collider(this.player, this.groundCollider);
    this.physics.add.collider(this.player, this.platformGroup);
    this.physics.add.overlap(
      this.player,
      this.hazardGroup,
      this.handleHazardOverlap,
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
      this.player.getSpeed()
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

    this.updateScoreHud();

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
    ]);

    this.jumpKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.enterKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.shiftKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.altSwitchKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);

    keyboard.on('keydown-SPACE', this.handleSpaceKeyDown, this);
    keyboard.on('keydown-ENTER', this.handleEnterKeyDown, this);
    keyboard.on('keydown-SHIFT', this.handleSwitchKeyDown, this);
    keyboard.on('keydown-E', this.handleSwitchKeyDown, this);
  }

  private handleSpaceKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) {
      return;
    }

    if (!this.isGameOver) {
      this.player.requestJump();
      return;
    }

    this.tryRestartFromKeyboard();
  };

  private handleEnterKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || !this.isGameOver) {
      return;
    }

    this.tryRestartFromKeyboard();
  };

  private handleSwitchKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || this.isGameOver) {
      return;
    }

    this.dimensionManager.requestSwitch();
  };

  private tryRestartFromKeyboard(): void {
    if (!this.isGameOver || this.isRestarting) {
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
    this.groundVisual.setTexture(
      current === 'BLUE' ? TEXTURE_KEYS.GROUND_TILE : TEXTURE_KEYS.GROUND_TILE_ORANGE
    );
    this.horizonStrip.setFillStyle(palette.horizon, 0.55);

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
    if (this.isGameOver) {
      return;
    }

    const hazard = hazardObj as DimensionHazard;
    if (!hazard.isDimensionActive()) {
      return;
    }

    this.triggerGameOver();
  };

  private triggerGameOver(): void {
    if (this.isGameOver) {
      return;
    }

    this.isGameOver = true;
    this.gameOverAtMs = this.time.now;

    this.dimensionManager.setSwitchingEnabled(false);
    this.player.freezeOnDeath();

    this.bgTween?.stop();
    this.overlayTween?.stop();
    this.transitionOverlay.setAlpha(0);

    const finalScore = this.scoreManager.commitFinalScore();
    this.setGameplayHudVisible(false);
    this.gameOverOverlay.show(finalScore);
  }

  private setGameplayHudVisible(visible: boolean): void {
    this.dimensionLabel.setVisible(visible);
    this.controlsHintText.setVisible(visible);
    this.distanceText.setVisible(visible);
    this.bestDistanceText.setVisible(visible);
    this.spawnerDebugText?.setVisible(visible);
  }

  private scrollWorld(deltaSeconds: number): void {
    const worldSpeed = this.player.getSpeed();

    this.farGrid.tilePositionX +=
      worldSpeed * WORLD_CONFIG.PARALLAX_FAR_SPEED_FACTOR * deltaSeconds;
    this.midSilhouettes.tilePositionX +=
      worldSpeed * WORLD_CONFIG.PARALLAX_MID_SPEED_FACTOR * deltaSeconds;
    this.groundVisual.tilePositionX += worldSpeed * deltaSeconds;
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
    if (this.platformGroup.scene) {
      this.platformGroup.destroy(true);
    }
    if (this.hazardGroup.scene) {
      this.hazardGroup.destroy(true);
    }
    this.gameOverOverlay.destroy();

    this.bgTween?.stop();
    this.bgTween = undefined;
    this.overlayTween?.stop();
    this.overlayTween = undefined;

    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.off('keydown-SPACE', this.handleSpaceKeyDown, this);
      keyboard.off('keydown-ENTER', this.handleEnterKeyDown, this);
      keyboard.off('keydown-SHIFT', this.handleSwitchKeyDown, this);
      keyboard.off('keydown-E', this.handleSwitchKeyDown, this);
      keyboard.removeCapture([
        Phaser.Input.Keyboard.KeyCodes.SPACE,
        Phaser.Input.Keyboard.KeyCodes.ENTER,
        Phaser.Input.Keyboard.KeyCodes.SHIFT,
        Phaser.Input.Keyboard.KeyCodes.E,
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
    }
  }
}
