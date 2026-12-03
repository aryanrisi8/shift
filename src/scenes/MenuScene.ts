import Phaser from 'phaser';
import {
  COLORS,
  DIMENSION_PALETTES,
  GAME_CONFIG,
  SCENE_KEYS,
  TEXTURE_KEYS,
  WORLD_CONFIG,
} from '../config/constants';
import { ScoreManager } from '../systems/ScoreManager';
import { SettingsManager, type GameSettings } from '../systems/SettingsManager';
import { SettingsOverlay } from '../ui/SettingsOverlay';

export class MenuScene extends Phaser.Scene {
  private settingsManager!: SettingsManager;
  private settingsOverlay!: SettingsOverlay;
  private unsubscribeSettings?: () => void;

  private farGrid!: Phaser.GameObjects.TileSprite;
  private midSilhouettes!: Phaser.GameObjects.TileSprite;
  private horizonGlow!: Phaser.GameObjects.Rectangle;
  private cyanAccentBar!: Phaser.GameObjects.Rectangle;
  private orangeAccentBar!: Phaser.GameObjects.Rectangle;
  private accentPulseTween?: Phaser.Tweens.Tween;

  private playButtonBg!: Phaser.GameObjects.Rectangle;
  private playButtonText!: Phaser.GameObjects.Text;
  private settingsButtonBg!: Phaser.GameObjects.Rectangle;
  private settingsButtonText!: Phaser.GameObjects.Text;

  private spaceKey?: Phaser.Input.Keyboard.Key;
  private enterKey?: Phaser.Input.Keyboard.Key;
  private escKey?: Phaser.Input.Keyboard.Key;

  private pressedButton: 'PLAY' | 'SETTINGS' | null = null;
  private isStartingRun = false;
  private hasShutdown = false;

  constructor() {
    super({ key: SCENE_KEYS.MENU });
  }

  public create(): void {
    this.isStartingRun = false;
    this.hasShutdown = false;
    this.pressedButton = null;
    this.input.enabled = true;
    this.cameras.main.setScroll(0, 0);
    this.cameras.main.resetFX();
    this.cameras.main.setBackgroundColor(DIMENSION_PALETTES.BLUE.backgroundHex);

    this.settingsManager = new SettingsManager();
    const scoreManager = new ScoreManager();
    const bestDistance = scoreManager.getBestDistance();

    this.createBackground();
    this.createMenuUi(bestDistance);

    this.settingsOverlay = new SettingsOverlay(
      this,
      this.settingsManager,
      () => {
        this.onSettingsClosed();
      }
    );

    this.applyBackgroundSettings(this.settingsManager.getSettings());
    this.unsubscribeSettings = this.settingsManager.subscribe((settings) => {
      this.applyBackgroundSettings(settings);
    });

    this.createInput();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  public override update(_time: number, delta: number): void {
    if (this.hasShutdown || !this.settingsManager.isBackgroundEffectsEnabled()) {
      return;
    }

    const deltaSeconds = Math.min(delta / 1000, 0.05);
    this.farGrid.tilePositionX += 38 * deltaSeconds;
    this.midSilhouettes.tilePositionX += 76 * deltaSeconds;
  }

  private createBackground(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const blue = DIMENSION_PALETTES.BLUE;
    const orange = DIMENSION_PALETTES.ORANGE;

    this.horizonGlow = this.add
      .rectangle(cx, WORLD_CONFIG.GROUND_Y - 52, GAME_CONFIG.WIDTH, 116, blue.horizon, 0.55)
      .setDepth(0);

    this.farGrid = this.add
      .tileSprite(0, 0, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT, TEXTURE_KEYS.BG_FAR_GRID)
      .setOrigin(0, 0)
      .setDepth(1)
      .setAlpha(0.6);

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
      .setDepth(2)
      .setAlpha(0.85);

    this.add
      .rectangle(
        cx,
        WORLD_CONFIG.GROUND_Y + WORLD_CONFIG.GROUND_HEIGHT / 2,
        GAME_CONFIG.WIDTH,
        WORLD_CONFIG.GROUND_HEIGHT,
        0x060b18,
        0.95
      )
      .setDepth(3);

    this.add
      .rectangle(cx, WORLD_CONFIG.GROUND_Y + 1, GAME_CONFIG.WIDTH, 2, blue.groundEdge, 0.8)
      .setDepth(3.1);

    // Dual-dimension cyan & amber accent bars anchoring SHIFT's identity.
    this.cyanAccentBar = this.add
      .rectangle(cx - 125, 114, 150, 3, blue.accent, 0.9)
      .setDepth(4);
    this.orangeAccentBar = this.add
      .rectangle(cx + 125, 114, 150, 3, orange.accent, 0.9)
      .setDepth(4);
  }

  private createMenuUi(bestDistance: number): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const blue = DIMENSION_PALETTES.BLUE;
    const orange = DIMENSION_PALETTES.ORANGE;

    this.add
      .text(cx, 72, 'DUAL-DIMENSION RUNNER', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: orange.accentHex,
        letterSpacing: 3,
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.add
      .text(cx, 150, 'SHIFT', {
        fontFamily: 'monospace',
        fontSize: '56px',
        fontStyle: 'bold',
        color: '#e6ffff',
        letterSpacing: 12,
      })
      .setOrigin(0.5)
      .setDepth(10);

    const bestCardWidth = 264;
    this.add
      .rectangle(cx, 208, bestCardWidth, 34, 0x0a1326, 0.92)
      .setStrokeStyle(1.5, blue.accent, 0.7)
      .setDepth(10);

    this.add
      .text(cx, 208, `BEST DISTANCE: ${bestDistance} m`, {
        fontFamily: 'monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: bestDistance > 0 ? '#ffd54f' : blue.accentHex,
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.playButtonBg = this.add
      .rectangle(cx, 272, 232, 50, 0x0d284d, 1)
      .setStrokeStyle(2, blue.accent, 1)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    this.playButtonText = this.add
      .text(cx, 272, 'PLAY', {
        fontFamily: 'monospace',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#e6ffff',
        letterSpacing: 3,
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.settingsButtonBg = this.add
      .rectangle(cx, 336, 232, 42, 0x161214, 0.96)
      .setStrokeStyle(1.5, orange.accent, 0.9)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    this.settingsButtonText = this.add
      .text(cx, 336, 'SETTINGS', {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffe0b2',
        letterSpacing: 2,
      })
      .setOrigin(0.5)
      .setDepth(10);

    // Compact Controls Guide card
    this.add
      .rectangle(cx, 418, 412, 76, 0x091122, 0.88)
      .setStrokeStyle(1, 0x1b3459, 0.9)
      .setDepth(10);

    this.add
      .text(cx, 394, 'CONTROLS', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: COLORS.HUD_MUTED,
        letterSpacing: 2,
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.add
      .text(cx, 416, 'SPACE : Jump     |     SHIFT / E : Switch Dimension', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#d8f9ff',
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.add
      .text(cx, 437, 'ESC / P : Pause During Run', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: orange.accentHex,
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.add
      .text(cx, 488, 'Press SPACE or ENTER to start', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.playButtonBg.on('pointerover', this.handlePlayOver, this);
    this.playButtonBg.on('pointerout', this.handlePlayOut, this);
    this.playButtonBg.on('pointerdown', this.handlePlayDown, this);
    this.playButtonBg.on('pointerup', this.handlePlayUp, this);

    this.settingsButtonBg.on('pointerover', this.handleSettingsOver, this);
    this.settingsButtonBg.on('pointerout', this.handleSettingsOut, this);
    this.settingsButtonBg.on('pointerdown', this.handleSettingsDown, this);
    this.settingsButtonBg.on('pointerup', this.handleSettingsUp, this);

    this.input.on('pointerup', this.handleScenePointerUp, this);
  }

  private applyBackgroundSettings(settings: GameSettings): void {
    this.accentPulseTween?.stop();
    this.accentPulseTween = undefined;

    if (settings.backgroundEffects) {
      this.farGrid.setVisible(true).setAlpha(0.6);
      this.midSilhouettes.setVisible(true).setAlpha(0.85);
      this.horizonGlow.setAlpha(0.55);
      this.cyanAccentBar.setAlpha(0.9);
      this.orangeAccentBar.setAlpha(0.9);

      if (this.tweens) {
        this.accentPulseTween = this.tweens.add({
          targets: [this.cyanAccentBar, this.orangeAccentBar],
          alpha: 0.45,
          duration: 1400,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      }
    } else {
      this.farGrid.setVisible(false);
      this.midSilhouettes.setVisible(false);
      this.horizonGlow.setAlpha(0.22);
      this.cyanAccentBar.setAlpha(0.5);
      this.orangeAccentBar.setAlpha(0.5);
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
      Phaser.Input.Keyboard.KeyCodes.ESC,
    ]);

    this.spaceKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.enterKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.escKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);

    keyboard.on('keydown-SPACE', this.handleStartKeyDown, this);
    keyboard.on('keydown-ENTER', this.handleStartKeyDown, this);
    keyboard.on('keydown-ESC', this.handleEscKeyDown, this);
  }

  private handleStartKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || this.hasShutdown || this.settingsOverlay.isOpen()) {
      return;
    }
    this.startGameRun();
  };

  private handleEscKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || this.hasShutdown) {
      return;
    }
    if (this.settingsOverlay.isOpen()) {
      this.settingsOverlay.hide();
      this.onSettingsClosed();
    }
  };

  private onSettingsClosed(): void {
    this.handleSettingsOut();
    this.setMenuButtonsInteractive(true);
  }

  private setMenuButtonsInteractive(enabled: boolean): void {
    if (this.playButtonBg?.scene) {
      if (enabled) {
        this.playButtonBg.setInteractive({ useHandCursor: true });
      } else {
        this.playButtonBg.disableInteractive();
      }
    }
    if (this.settingsButtonBg?.scene) {
      if (enabled) {
        this.settingsButtonBg.setInteractive({ useHandCursor: true });
      } else {
        this.settingsButtonBg.disableInteractive();
      }
    }
  }

  private startGameRun(): void {
    if (this.isStartingRun || this.hasShutdown || this.settingsOverlay.isOpen()) {
      return;
    }
    this.isStartingRun = true;
    this.scene.start(SCENE_KEYS.GAME);
  }

  private openSettings(): void {
    if (this.isStartingRun || this.hasShutdown || this.settingsOverlay.isOpen()) {
      return;
    }
    this.setMenuButtonsInteractive(false);
    this.settingsOverlay.show();
  }

  private handlePlayOver(): void {
    this.playButtonBg.setFillStyle(0x133b70, 1);
    this.playButtonText.setColor(DIMENSION_PALETTES.BLUE.accentHex);
    this.playButtonBg.setScale(1.03);
    this.playButtonText.setScale(1.03);
  }

  private handlePlayOut(): void {
    this.playButtonBg.setFillStyle(0x0d284d, 1);
    this.playButtonText.setColor('#e6ffff');
    this.playButtonBg.setScale(1);
    this.playButtonText.setScale(1);
  }

  private handlePlayDown(): void {
    this.pressedButton = 'PLAY';
    this.playButtonBg.setFillStyle(0x1a5096, 1);
  }

  private handlePlayUp(): void {
    this.pressedButton = null;
    this.startGameRun();
  }

  private handleSettingsOver(): void {
    this.settingsButtonBg.setFillStyle(0x3a1c0d, 1);
    this.settingsButtonText.setColor(DIMENSION_PALETTES.ORANGE.accentHex);
    this.settingsButtonBg.setScale(1.03);
    this.settingsButtonText.setScale(1.03);
  }

  private handleSettingsOut(): void {
    this.settingsButtonBg.setFillStyle(0x161214, 0.96);
    this.settingsButtonText.setColor('#ffe0b2');
    this.settingsButtonBg.setScale(1);
    this.settingsButtonText.setScale(1);
  }

  private handleSettingsDown(): void {
    this.pressedButton = 'SETTINGS';
    this.settingsButtonBg.setFillStyle(0x522611, 1);
  }

  private handleSettingsUp(): void {
    this.pressedButton = null;
    this.openSettings();
  }

  private handleScenePointerUp(pointer: Phaser.Input.Pointer): void {
    const pending = this.pressedButton;
    if (!pending || this.hasShutdown) {
      return;
    }
    this.pressedButton = null;

    const btn = pending === 'PLAY' ? this.playButtonBg : this.settingsButtonBg;
    const halfW = btn.width / 2 + 18;
    const halfH = btn.height / 2 + 18;
    if (Math.abs(pointer.x - btn.x) <= halfW && Math.abs(pointer.y - btn.y) <= halfH) {
      if (pending === 'PLAY') {
        this.startGameRun();
      } else {
        this.openSettings();
      }
    } else if (pending === 'PLAY') {
      this.handlePlayOut();
    } else {
      this.handleSettingsOut();
    }
  }

  private handleShutdown(): void {
    if (this.hasShutdown) {
      return;
    }
    this.hasShutdown = true;
    this.pressedButton = null;

    this.unsubscribeSettings?.();
    this.unsubscribeSettings = undefined;
    this.settingsManager.destroy();
    this.settingsOverlay.destroy();

    this.accentPulseTween?.stop();
    this.accentPulseTween = undefined;
    this.tweens.killAll();

    this.input.off('pointerup', this.handleScenePointerUp, this);
    if (this.playButtonBg?.scene) {
      this.playButtonBg.off('pointerover', this.handlePlayOver, this);
      this.playButtonBg.off('pointerout', this.handlePlayOut, this);
      this.playButtonBg.off('pointerdown', this.handlePlayDown, this);
      this.playButtonBg.off('pointerup', this.handlePlayUp, this);
      this.playButtonBg.disableInteractive();
    }
    if (this.settingsButtonBg?.scene) {
      this.settingsButtonBg.off('pointerover', this.handleSettingsOver, this);
      this.settingsButtonBg.off('pointerout', this.handleSettingsOut, this);
      this.settingsButtonBg.off('pointerdown', this.handleSettingsDown, this);
      this.settingsButtonBg.off('pointerup', this.handleSettingsUp, this);
      this.settingsButtonBg.disableInteractive();
    }

    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.off('keydown-SPACE', this.handleStartKeyDown, this);
      keyboard.off('keydown-ENTER', this.handleStartKeyDown, this);
      keyboard.off('keydown-ESC', this.handleEscKeyDown, this);
      keyboard.removeCapture([
        Phaser.Input.Keyboard.KeyCodes.SPACE,
        Phaser.Input.Keyboard.KeyCodes.ENTER,
        Phaser.Input.Keyboard.KeyCodes.ESC,
      ]);
      if (this.spaceKey) {
        keyboard.removeKey(this.spaceKey, true);
        this.spaceKey = undefined;
      }
      if (this.enterKey) {
        keyboard.removeKey(this.enterKey, true);
        this.enterKey = undefined;
      }
      if (this.escKey) {
        keyboard.removeKey(this.escKey, true);
        this.escKey = undefined;
      }
    }
  }
}
