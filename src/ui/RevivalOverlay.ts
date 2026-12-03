import Phaser from 'phaser';
import {
  COLORS,
  DIMENSION_PALETTES,
  GAME_CONFIG,
  HEART_CONFIG,
} from '../config/constants';

export interface RevivalPromptData {
  currentDistance: number;
  heartsRemaining: number;
  multiplierRemainingMs: number;
}

export class RevivalOverlay {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly scrim: Phaser.GameObjects.Rectangle;
  private readonly heartsValueText: Phaser.GameObjects.Text;
  private readonly distanceValueText: Phaser.GameObjects.Text;
  private readonly multiplierNoteText: Phaser.GameObjects.Text;
  private readonly reviveButtonBg: Phaser.GameObjects.Rectangle;
  private readonly reviveButtonText: Phaser.GameObjects.Text;
  private readonly endRunButtonBg: Phaser.GameObjects.Rectangle;
  private readonly endRunButtonText: Phaser.GameObjects.Text;
  private readonly onRevive: () => void;
  private readonly onEndRun: () => void;
  private showTween?: Phaser.Tweens.Tween;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    onRevive: () => void,
    onEndRun: () => void
  ) {
    this.scene = scene;
    this.onRevive = onRevive;
    this.onEndRun = onEndRun;

    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;
    const blue = DIMENSION_PALETTES.BLUE;
    const orange = DIMENSION_PALETTES.ORANGE;

    this.container = scene.add.container(0, 0).setDepth(52).setVisible(false);
    if (typeof this.container.setScrollFactor === 'function') {
      this.container.setScrollFactor(0);
    }

    this.scrim = scene.add
      .rectangle(cx, cy, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT, 0x050914, 0.84)
      .setInteractive();
    this.scrim.disableInteractive();

    const panelWidth = 490;
    const panelHeight = 356;
    const panelBg = scene.add
      .rectangle(cx, cy, panelWidth, panelHeight, 0x0a1326, 0.96)
      .setStrokeStyle(2, 0xff2e63, 0.95);

    const topAccent = scene.add.rectangle(
      cx,
      cy - panelHeight / 2 + 2,
      panelWidth - 4,
      3,
      blue.accent,
      0.95
    );

    const subtitleText = scene.add
      .text(cx, cy - 140, 'EXTRA LIFE AVAILABLE', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ff7aa2',
        letterSpacing: 3,
      })
      .setOrigin(0.5);

    const headingText = scene.add
      .text(cx, cy - 108, 'USE A HEART TO REVIVE?', {
        fontFamily: 'monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(0.5);

    this.heartsValueText = scene.add
      .text(cx, cy - 64, 'STORED HEARTS: 1 / 3', {
        fontFamily: 'monospace',
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#ff5c8a',
        backgroundColor: '#260b19',
        padding: { x: 12, y: 5 },
      })
      .setOrigin(0.5);

    this.distanceValueText = scene.add
      .text(cx, cy - 22, 'CURRENT DISTANCE: 0 m', {
        fontFamily: 'monospace',
        fontSize: '16px',
        fontStyle: 'bold',
        color: blue.accentHex,
      })
      .setOrigin(0.5);

    this.multiplierNoteText = scene.add
      .text(cx, cy + 6, '2X MULTIPLIER WILL BE PRESERVED', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffd54f',
      })
      .setOrigin(0.5)
      .setVisible(false);

    const perkNoteText = scene.add
      .text(cx, cy + 32, 'Reviving grants 3.0s invincibility at your current distance', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.reviveButtonBg = scene.add
      .rectangle(cx - 110, cy + 92, 196, 48, 0x0d2b45, 1)
      .setStrokeStyle(2, blue.accent, 1)
      .setInteractive({ useHandCursor: true });
    this.reviveButtonBg.disableInteractive();

    this.reviveButtonText = scene.add
      .text(cx - 110, cy + 92, 'REVIVE (-1 ♥)', {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(0.5);

    this.endRunButtonBg = scene.add
      .rectangle(cx + 110, cy + 92, 196, 48, 0x26120a, 1)
      .setStrokeStyle(2, orange.accent, 0.9)
      .setInteractive({ useHandCursor: true });
    this.endRunButtonBg.disableInteractive();

    this.endRunButtonText = scene.add
      .text(cx + 110, cy + 92, 'END RUN', {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffe0b2',
      })
      .setOrigin(0.5);

    const hintText = scene.add
      .text(cx, cy + 144, 'R or ENTER : Revive   |   X or ESC : End Run', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.reviveButtonBg.on('pointerover', this.handleReviveOver, this);
    this.reviveButtonBg.on('pointerout', this.handleReviveOut, this);
    this.reviveButtonBg.on('pointerdown', this.handleReviveDown, this);
    this.reviveButtonBg.on('pointerup', this.handleReviveUp, this);

    this.endRunButtonBg.on('pointerover', this.handleEndRunOver, this);
    this.endRunButtonBg.on('pointerout', this.handleEndRunOut, this);
    this.endRunButtonBg.on('pointerdown', this.handleEndRunDown, this);
    this.endRunButtonBg.on('pointerup', this.handleEndRunUp, this);

    this.container.add([
      this.scrim,
      panelBg,
      topAccent,
      subtitleText,
      headingText,
      this.heartsValueText,
      this.distanceValueText,
      this.multiplierNoteText,
      perkNoteText,
      this.reviveButtonBg,
      this.reviveButtonText,
      this.endRunButtonBg,
      this.endRunButtonText,
      hintText,
    ]);
  }

  public show(data: RevivalPromptData): void {
    this.heartsValueText.setText(
      `STORED HEARTS: ${data.heartsRemaining} / ${HEART_CONFIG.MAX_HEARTS}`
    );
    this.distanceValueText.setText(`CURRENT DISTANCE: ${data.currentDistance} m`);

    if (data.multiplierRemainingMs > 0) {
      const secs = (data.multiplierRemainingMs / 1000).toFixed(1);
      this.multiplierNoteText.setText(`2X SCORE PRESERVED (${secs}s remaining)`);
      this.multiplierNoteText.setVisible(true);
    } else {
      this.multiplierNoteText.setVisible(false);
    }

    this.handleReviveOut();
    this.handleEndRunOut();
    this.scrim.setInteractive();
    this.reviveButtonBg.setInteractive({ useHandCursor: true });
    this.endRunButtonBg.setInteractive({ useHandCursor: true });
    this.showTween?.stop();
    this.container.setVisible(true);
    if (this.scene?.tweens && typeof this.container.setAlpha === 'function') {
      this.container.setAlpha(0);
      this.showTween = this.scene.tweens.add({
        targets: this.container,
        alpha: 1,
        duration: 160,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          this.showTween = undefined;
        },
      });
    }
  }

  public hide(): void {
    this.showTween?.stop();
    this.showTween = undefined;
    this.container.setVisible(false);
    if (this.reviveButtonBg.scene) {
      this.reviveButtonBg.disableInteractive();
    }
    if (this.endRunButtonBg.scene) {
      this.endRunButtonBg.disableInteractive();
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
    this.showTween?.stop();
    this.showTween = undefined;

    if (this.reviveButtonBg.scene) {
      this.reviveButtonBg.off('pointerover', this.handleReviveOver, this);
      this.reviveButtonBg.off('pointerout', this.handleReviveOut, this);
      this.reviveButtonBg.off('pointerdown', this.handleReviveDown, this);
      this.reviveButtonBg.off('pointerup', this.handleReviveUp, this);
      this.reviveButtonBg.disableInteractive();
    }

    if (this.endRunButtonBg.scene) {
      this.endRunButtonBg.off('pointerover', this.handleEndRunOver, this);
      this.endRunButtonBg.off('pointerout', this.handleEndRunOut, this);
      this.endRunButtonBg.off('pointerdown', this.handleEndRunDown, this);
      this.endRunButtonBg.off('pointerup', this.handleEndRunUp, this);
      this.endRunButtonBg.disableInteractive();
    }

    if (this.scrim.scene) {
      this.scrim.disableInteractive();
    }

    if (this.container.scene) {
      this.container.destroy(true);
    }
  }

  private handleReviveOver(): void {
    this.reviveButtonBg.setFillStyle(0x14446b, 1);
    this.reviveButtonText.setColor(DIMENSION_PALETTES.BLUE.accentHex);
    if (typeof this.reviveButtonBg.setScale === 'function') {
      this.reviveButtonBg.setScale(1.03);
      this.reviveButtonText.setScale(1.03);
    }
  }

  private handleReviveOut(): void {
    this.reviveButtonBg.setFillStyle(0x0d2b45, 1);
    this.reviveButtonText.setColor('#e6ffff');
    if (typeof this.reviveButtonBg.setScale === 'function') {
      this.reviveButtonBg.setScale(1);
      this.reviveButtonText.setScale(1);
    }
  }

  private handleReviveDown(): void {
    this.reviveButtonBg.setFillStyle(0x1d5b8c, 1);
  }

  private handleReviveUp(): void {
    this.onRevive();
  }

  private handleEndRunOver(): void {
    this.endRunButtonBg.setFillStyle(0x472110, 1);
    this.endRunButtonText.setColor(DIMENSION_PALETTES.ORANGE.accentHex);
    if (typeof this.endRunButtonBg.setScale === 'function') {
      this.endRunButtonBg.setScale(1.03);
      this.endRunButtonText.setScale(1.03);
    }
  }

  private handleEndRunOut(): void {
    this.endRunButtonBg.setFillStyle(0x26120a, 1);
    this.endRunButtonText.setColor('#ffe0b2');
    if (typeof this.endRunButtonBg.setScale === 'function') {
      this.endRunButtonBg.setScale(1);
      this.endRunButtonText.setScale(1);
    }
  }

  private handleEndRunDown(): void {
    this.endRunButtonBg.setFillStyle(0x5e2c15, 1);
  }

  private handleEndRunUp(): void {
    this.onEndRun();
  }
}
