import Phaser from 'phaser';
import {
  COLORS,
  DIMENSION_PALETTES,
  GAME_CONFIG,
} from '../config/constants';
import type { FinalScoreResult } from '../systems/ScoreManager';

export class GameOverOverlay {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly scrim: Phaser.GameObjects.Rectangle;
  private readonly distanceValueText: Phaser.GameObjects.Text;
  private readonly bestValueText: Phaser.GameObjects.Text;
  private readonly newRecordText: Phaser.GameObjects.Text;
  private readonly restartButtonBg: Phaser.GameObjects.Rectangle;
  private readonly restartButtonText: Phaser.GameObjects.Text;
  private readonly onRestart: () => void;
  private isPressed = false;
  private restartTriggered = false;
  private destroyed = false;

  constructor(scene: Phaser.Scene, onRestart: () => void) {
    this.scene = scene;
    this.onRestart = onRestart;

    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;
    const blue = DIMENSION_PALETTES.BLUE;
    const orange = DIMENSION_PALETTES.ORANGE;

    this.container = scene.add.container(0, 0).setDepth(55).setVisible(false);

    // Block pointer interaction with underlying scene elements while Game Over is visible.
    this.scrim = scene.add
      .rectangle(cx, cy, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT, 0x050914, 0.84)
      .setInteractive();
    this.scrim.disableInteractive();

    const panelWidth = 460;
    const panelHeight = 368;
    const panelBg = scene.add
      .rectangle(cx, cy, panelWidth, panelHeight, 0x0a1326, 0.96)
      .setStrokeStyle(2, blue.accent, 0.95);

    const topAccent = scene.add.rectangle(
      cx,
      cy - panelHeight / 2 + 2,
      panelWidth - 4,
      3,
      orange.accent,
      0.9
    );

    const titleText = scene.add
      .text(cx, cy - 144, 'SHIFT', {
        fontFamily: 'monospace',
        fontSize: '16px',
        fontStyle: 'bold',
        color: blue.accentHex,
        letterSpacing: 6,
      })
      .setOrigin(0.5);

    const gameOverText = scene.add
      .text(cx, cy - 110, 'GAME OVER', {
        fontFamily: 'monospace',
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(0.5);

    this.newRecordText = scene.add
      .text(cx, cy - 72, 'NEW RECORD', {
        fontFamily: 'monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: orange.accentHex,
        backgroundColor: '#2b150b',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    const distanceLabel = scene.add
      .text(cx, cy - 36, 'DISTANCE TRAVELLED', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.distanceValueText = scene.add
      .text(cx, cy - 10, '0 m', {
        fontFamily: 'monospace',
        fontSize: '28px',
        fontStyle: 'bold',
        color: blue.accentHex,
      })
      .setOrigin(0.5);

    const bestLabel = scene.add
      .text(cx, cy + 32, 'BEST DISTANCE', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.bestValueText = scene.add
      .text(cx, cy + 56, '0 m', {
        fontFamily: 'monospace',
        fontSize: '22px',
        fontStyle: 'bold',
        color: orange.accentHex,
      })
      .setOrigin(0.5);

    this.restartButtonBg = scene.add
      .rectangle(cx, cy + 112, 210, 44, 0x0d2140, 1)
      .setStrokeStyle(2, blue.accent, 1)
      .setInteractive({ useHandCursor: true });
    this.restartButtonBg.disableInteractive();

    this.restartButtonText = scene.add
      .text(cx, cy + 112, 'RESTART', {
        fontFamily: 'monospace',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(0.5);

    const hintText = scene.add
      .text(cx, cy + 154, 'Press SPACE or ENTER to restart', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.restartButtonBg.on('pointerover', this.handleButtonOver, this);
    this.restartButtonBg.on('pointerout', this.handleButtonOut, this);
    this.restartButtonBg.on('pointerdown', this.handleButtonDown, this);
    this.restartButtonBg.on('pointerup', this.handleButtonUp, this);
    this.scene.input.on('pointerup', this.handleScenePointerUp, this);

    this.container.add([
      this.scrim,
      panelBg,
      topAccent,
      titleText,
      gameOverText,
      this.newRecordText,
      distanceLabel,
      this.distanceValueText,
      bestLabel,
      this.bestValueText,
      this.restartButtonBg,
      this.restartButtonText,
      hintText,
    ]);
  }

  public show(result: FinalScoreResult): void {
    if (this.destroyed) {
      return;
    }
    this.isPressed = false;
    this.restartTriggered = false;
    this.distanceValueText.setText(`${result.finalDistance} m`);
    this.bestValueText.setText(`${result.bestDistance} m`);
    this.newRecordText.setVisible(result.isNewRecord);
    this.handleButtonOut();
    this.scrim.setInteractive();
    this.restartButtonBg.setInteractive({ useHandCursor: true });
    this.container.setVisible(true);
  }

  public hide(): void {
    if (this.destroyed) {
      return;
    }
    this.isPressed = false;
    this.restartTriggered = false;
    this.container.setVisible(false);
    if (this.restartButtonBg.scene) {
      this.restartButtonBg.disableInteractive();
    }
    if (this.scrim.scene) {
      this.scrim.disableInteractive();
    }
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.isPressed = false;

    if (this.scene?.input) {
      this.scene.input.off('pointerup', this.handleScenePointerUp, this);
    }

    if (this.restartButtonBg.scene) {
      this.restartButtonBg.off('pointerover', this.handleButtonOver, this);
      this.restartButtonBg.off('pointerout', this.handleButtonOut, this);
      this.restartButtonBg.off('pointerdown', this.handleButtonDown, this);
      this.restartButtonBg.off('pointerup', this.handleButtonUp, this);
      this.restartButtonBg.disableInteractive();
    }

    if (this.scrim.scene) {
      this.scrim.disableInteractive();
    }

    if (this.container.scene) {
      this.container.destroy(true);
    }
  }

  private handleButtonOver(): void {
    this.restartButtonBg.setFillStyle(0x13335e, 1);
    this.restartButtonText.setColor(DIMENSION_PALETTES.BLUE.accentHex);
  }

  private handleButtonOut(): void {
    this.restartButtonBg.setFillStyle(0x0d2140, 1);
    this.restartButtonText.setColor('#e6ffff');
  }

  private handleButtonDown(): void {
    this.isPressed = true;
    this.restartButtonBg.setFillStyle(0x1a467a, 1);
  }

  private handleButtonUp(): void {
    this.isPressed = false;
    this.triggerRestart();
  }

  private handleScenePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.isPressed || this.destroyed || !this.container.visible) {
      return;
    }
    this.isPressed = false;
    const halfW = this.restartButtonBg.width / 2 + 18;
    const halfH = this.restartButtonBg.height / 2 + 18;
    if (
      Math.abs(pointer.x - this.restartButtonBg.x) <= halfW &&
      Math.abs(pointer.y - this.restartButtonBg.y) <= halfH
    ) {
      this.triggerRestart();
    } else {
      this.handleButtonOut();
    }
  }

  private triggerRestart(): void {
    if (this.destroyed || this.restartTriggered) {
      return;
    }
    this.restartTriggered = true;
    this.onRestart();
  }
}
