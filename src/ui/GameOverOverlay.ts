import Phaser from 'phaser';
import {
  COLORS,
  DIMENSION_PALETTES,
  GAME_CONFIG,
  WORLD_CONFIG,
} from '../config/constants';
import type { FinalScoreResult } from '../systems/ScoreManager';

export interface GameOverRunStats {
  durationMs: number;
  peakSpeed: number;
  phase: string;
  heartsRemaining: number;
}

export function formatRunDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export class GameOverOverlay {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly scrim: Phaser.GameObjects.Rectangle;
  private readonly distanceValueText: Phaser.GameObjects.Text;
  private readonly bestValueText: Phaser.GameObjects.Text;
  private readonly newRecordText: Phaser.GameObjects.Text;
  private readonly durationValueText: Phaser.GameObjects.Text;
  private readonly speedValueText: Phaser.GameObjects.Text;
  private readonly phaseValueText: Phaser.GameObjects.Text;
  private readonly heartsValueText: Phaser.GameObjects.Text;
  private readonly restartButtonBg: Phaser.GameObjects.Rectangle;
  private readonly restartButtonText: Phaser.GameObjects.Text;
  private readonly mainMenuButtonBg: Phaser.GameObjects.Rectangle;
  private readonly mainMenuButtonText: Phaser.GameObjects.Text;
  private readonly onRestart: () => void;
  private readonly onMainMenu?: () => void;
  private activeButton: 'retry' | 'menu' | null = null;
  private actionTriggered = false;
  private showTween?: Phaser.Tweens.Tween;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    onRestart: () => void,
    onMainMenu?: () => void
  ) {
    this.scene = scene;
    this.onRestart = onRestart;
    this.onMainMenu = onMainMenu;

    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;
    const blue = DIMENSION_PALETTES.BLUE;
    const orange = DIMENSION_PALETTES.ORANGE;

    this.container = scene.add.container(0, 0).setDepth(55).setVisible(false);
    if (typeof this.container.setScrollFactor === 'function') {
      this.container.setScrollFactor(0);
    }

    // Block pointer interaction with underlying scene elements while Game Over is visible.
    this.scrim = scene.add
      .rectangle(cx, cy, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT, 0x050914, 0.84)
      .setInteractive();
    this.scrim.disableInteractive();

    const panelWidth = 500;
    const panelHeight = 420;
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
      .text(cx, cy - 174, 'SHIFT', {
        fontFamily: 'monospace',
        fontSize: '16px',
        fontStyle: 'bold',
        color: blue.accentHex,
        letterSpacing: 6,
      })
      .setOrigin(0.5);

    const gameOverText = scene.add
      .text(cx, cy - 142, 'GAME OVER', {
        fontFamily: 'monospace',
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(0.5);

    this.newRecordText = scene.add
      .text(cx, cy - 106, 'NEW RECORD', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: orange.accentHex,
        backgroundColor: '#2b150b',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    const distanceLabel = scene.add
      .text(cx - 102, cy - 72, 'FINAL DISTANCE', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.distanceValueText = scene.add
      .text(cx - 102, cy - 45, '0 m', {
        fontFamily: 'monospace',
        fontSize: '28px',
        fontStyle: 'bold',
        color: blue.accentHex,
      })
      .setOrigin(0.5);

    const bestLabel = scene.add
      .text(cx + 102, cy - 72, 'BEST DISTANCE', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.bestValueText = scene.add
      .text(cx + 102, cy - 45, '0 m', {
        fontFamily: 'monospace',
        fontSize: '28px',
        fontStyle: 'bold',
        color: orange.accentHex,
      })
      .setOrigin(0.5);

    const statsCard = scene.add
      .rectangle(cx, cy + 28, 438, 92, 0x071022, 0.92)
      .setStrokeStyle(1, 0x243b5e, 0.9);

    const statsHeading = scene.add
      .text(cx, cy - 4, 'RUN STATISTICS', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: COLORS.HUD_MUTED,
        letterSpacing: 3,
      })
      .setOrigin(0.5);

    const durationLabel = scene.add
      .text(cx - 158, cy + 22, 'DURATION', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.durationValueText = scene.add
      .text(cx - 158, cy + 44, '00:00', {
        fontFamily: 'monospace',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(0.5);

    const speedLabel = scene.add
      .text(cx - 52, cy + 22, 'TOP SPEED', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.speedValueText = scene.add
      .text(cx - 52, cy + 44, '340 px/s', {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: blue.accentHex,
      })
      .setOrigin(0.5);

    const phaseLabel = scene.add
      .text(cx + 58, cy + 22, 'PHASE', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.phaseValueText = scene.add
      .text(cx + 58, cy + 44, 'Warmup', {
        fontFamily: 'monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(0.5);

    const heartsLabel = scene.add
      .text(cx + 162, cy + 22, 'HEARTS', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.heartsValueText = scene.add
      .text(cx + 162, cy + 44, '0', {
        fontFamily: 'monospace',
        fontSize: '16px',
        fontStyle: 'bold',
        color: orange.accentHex,
      })
      .setOrigin(0.5);

    this.restartButtonBg = scene.add
      .rectangle(cx - 98, cy + 124, 176, 44, 0x0d2140, 1)
      .setStrokeStyle(2, blue.accent, 1)
      .setInteractive({ useHandCursor: true });
    this.restartButtonBg.disableInteractive();

    this.restartButtonText = scene.add
      .text(cx - 98, cy + 124, 'RETRY', {
        fontFamily: 'monospace',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(0.5);

    this.mainMenuButtonBg = scene.add
      .rectangle(cx + 98, cy + 124, 176, 44, 0x1e140f, 1)
      .setStrokeStyle(2, orange.accent, 0.95)
      .setInteractive({ useHandCursor: true });
    this.mainMenuButtonBg.disableInteractive();

    this.mainMenuButtonText = scene.add
      .text(cx + 98, cy + 124, 'MAIN MENU', {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffe8d6',
      })
      .setOrigin(0.5);

    const hintText = scene.add
      .text(cx, cy + 174, 'SPACE or ENTER — Retry', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.restartButtonBg.on('pointerover', this.handleRetryOver, this);
    this.restartButtonBg.on('pointerout', this.handleRetryOut, this);
    this.restartButtonBg.on('pointerdown', this.handleRetryDown, this);
    this.restartButtonBg.on('pointerup', this.handleRetryUp, this);

    this.mainMenuButtonBg.on('pointerover', this.handleMenuOver, this);
    this.mainMenuButtonBg.on('pointerout', this.handleMenuOut, this);
    this.mainMenuButtonBg.on('pointerdown', this.handleMenuDown, this);
    this.mainMenuButtonBg.on('pointerup', this.handleMenuUp, this);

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
      statsCard,
      statsHeading,
      durationLabel,
      this.durationValueText,
      speedLabel,
      this.speedValueText,
      phaseLabel,
      this.phaseValueText,
      heartsLabel,
      this.heartsValueText,
      this.restartButtonBg,
      this.restartButtonText,
      this.mainMenuButtonBg,
      this.mainMenuButtonText,
      hintText,
    ]);
  }

  public show(result: FinalScoreResult, stats?: GameOverRunStats): void {
    if (this.destroyed) {
      return;
    }
    this.activeButton = null;
    this.actionTriggered = false;
    this.distanceValueText.setText(`${result.finalDistance} m`);
    this.bestValueText.setText(`${result.bestDistance} m`);
    this.newRecordText.setVisible(result.isNewRecord);

    const safeStats = stats ?? {
      durationMs: 0,
      peakSpeed: WORLD_CONFIG.SCROLL_SPEED,
      phase: 'Warmup',
      heartsRemaining: 0,
    };
    this.durationValueText.setText(formatRunDuration(safeStats.durationMs));
    this.speedValueText.setText(`${Math.round(safeStats.peakSpeed)} px/s`);
    this.phaseValueText.setText(safeStats.phase);
    this.heartsValueText.setText(`${safeStats.heartsRemaining}`);

    this.handleRetryOut();
    this.handleMenuOut();
    this.scrim.setInteractive();
    this.restartButtonBg.setInteractive({ useHandCursor: true });
    this.mainMenuButtonBg.setInteractive({ useHandCursor: true });

    this.showTween?.stop();
    this.container.setVisible(true);
    if (this.scene?.tweens && typeof this.container.setAlpha === 'function') {
      this.container.setAlpha(0);
      this.showTween = this.scene.tweens.add({
        targets: this.container,
        alpha: 1,
        duration: 180,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          this.showTween = undefined;
        },
      });
    }
  }

  public hide(): void {
    if (this.destroyed) {
      return;
    }
    this.showTween?.stop();
    this.showTween = undefined;
    this.activeButton = null;
    this.actionTriggered = false;
    this.container.setVisible(false);
    if (this.restartButtonBg.scene) {
      this.restartButtonBg.disableInteractive();
    }
    if (this.mainMenuButtonBg.scene) {
      this.mainMenuButtonBg.disableInteractive();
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
    this.activeButton = null;
    this.showTween?.stop();
    this.showTween = undefined;

    if (this.scene?.input) {
      this.scene.input.off('pointerup', this.handleScenePointerUp, this);
    }

    if (this.restartButtonBg.scene) {
      this.restartButtonBg.off('pointerover', this.handleRetryOver, this);
      this.restartButtonBg.off('pointerout', this.handleRetryOut, this);
      this.restartButtonBg.off('pointerdown', this.handleRetryDown, this);
      this.restartButtonBg.off('pointerup', this.handleRetryUp, this);
      this.restartButtonBg.disableInteractive();
    }

    if (this.mainMenuButtonBg.scene) {
      this.mainMenuButtonBg.off('pointerover', this.handleMenuOver, this);
      this.mainMenuButtonBg.off('pointerout', this.handleMenuOut, this);
      this.mainMenuButtonBg.off('pointerdown', this.handleMenuDown, this);
      this.mainMenuButtonBg.off('pointerup', this.handleMenuUp, this);
      this.mainMenuButtonBg.disableInteractive();
    }

    if (this.scrim.scene) {
      this.scrim.disableInteractive();
    }

    if (this.container.scene) {
      this.container.destroy(true);
    }
  }

  private handleRetryOver(): void {
    this.restartButtonBg.setFillStyle(0x13335e, 1);
    this.restartButtonText.setColor(DIMENSION_PALETTES.BLUE.accentHex);
    if (typeof this.restartButtonBg.setScale === 'function') {
      this.restartButtonBg.setScale(1.03);
      this.restartButtonText.setScale(1.03);
    }
  }

  private handleRetryOut(): void {
    this.restartButtonBg.setFillStyle(0x0d2140, 1);
    this.restartButtonText.setColor('#e6ffff');
    if (typeof this.restartButtonBg.setScale === 'function') {
      this.restartButtonBg.setScale(1);
      this.restartButtonText.setScale(1);
    }
  }

  private handleRetryDown(): void {
    this.activeButton = 'retry';
    this.restartButtonBg.setFillStyle(0x1a467a, 1);
  }

  private handleRetryUp(): void {
    this.activeButton = null;
    this.triggerRestart();
  }

  private handleMenuOver(): void {
    this.mainMenuButtonBg.setFillStyle(0x311e15, 1);
    this.mainMenuButtonText.setColor(DIMENSION_PALETTES.ORANGE.accentHex);
    if (typeof this.mainMenuButtonBg.setScale === 'function') {
      this.mainMenuButtonBg.setScale(1.03);
      this.mainMenuButtonText.setScale(1.03);
    }
  }

  private handleMenuOut(): void {
    this.mainMenuButtonBg.setFillStyle(0x1e140f, 1);
    this.mainMenuButtonText.setColor('#ffe8d6');
    if (typeof this.mainMenuButtonBg.setScale === 'function') {
      this.mainMenuButtonBg.setScale(1);
      this.mainMenuButtonText.setScale(1);
    }
  }

  private handleMenuDown(): void {
    this.activeButton = 'menu';
    this.mainMenuButtonBg.setFillStyle(0x452a1d, 1);
  }

  private handleMenuUp(): void {
    this.activeButton = null;
    this.triggerMainMenu();
  }

  private handleScenePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.activeButton || this.destroyed || !this.container.visible) {
      return;
    }
    const target = this.activeButton;
    this.activeButton = null;

    if (target === 'retry') {
      const halfW = this.restartButtonBg.width / 2 + 18;
      const halfH = this.restartButtonBg.height / 2 + 18;
      if (
        Math.abs(pointer.x - this.restartButtonBg.x) <= halfW &&
        Math.abs(pointer.y - this.restartButtonBg.y) <= halfH
      ) {
        this.triggerRestart();
      } else {
        this.handleRetryOut();
      }
      return;
    }

    const halfW = this.mainMenuButtonBg.width / 2 + 18;
    const halfH = this.mainMenuButtonBg.height / 2 + 18;
    if (
      Math.abs(pointer.x - this.mainMenuButtonBg.x) <= halfW &&
      Math.abs(pointer.y - this.mainMenuButtonBg.y) <= halfH
    ) {
      this.triggerMainMenu();
    } else {
      this.handleMenuOut();
    }
  }

  private triggerRestart(): void {
    if (this.destroyed || this.actionTriggered) {
      return;
    }
    this.actionTriggered = true;
    this.onRestart();
  }

  private triggerMainMenu(): void {
    if (this.destroyed || this.actionTriggered) {
      return;
    }
    this.actionTriggered = true;
    this.onMainMenu?.();
  }
}
