import Phaser from 'phaser';
import {
  COLORS,
  DIMENSION_PALETTES,
  GAME_CONFIG,
} from '../config/constants';

type PauseButtonId = 'resume' | 'restart' | 'menu';

interface PauseButtonRefs {
  id: PauseButtonId;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  baseFill: number;
  hoverFill: number;
  downFill: number;
  hoverTextColor: string;
}

export interface PauseOverlayCallbacks {
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

export class PauseOverlay {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly scrim: Phaser.GameObjects.Rectangle;
  private readonly buttons: PauseButtonRefs[];
  private readonly callbacks: PauseOverlayCallbacks;
  private activeButton: PauseButtonId | null = null;
  private actionTriggered = false;
  private showTween?: Phaser.Tweens.Tween;
  private destroyed = false;

  constructor(scene: Phaser.Scene, callbacks: PauseOverlayCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;

    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;
    const blue = DIMENSION_PALETTES.BLUE;
    const orange = DIMENSION_PALETTES.ORANGE;

    this.container = scene.add.container(0, 0).setDepth(50).setVisible(false);
    if (typeof this.container.setScrollFactor === 'function') {
      this.container.setScrollFactor(0);
    }

    this.scrim = scene.add
      .rectangle(cx, cy, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT, 0x050914, 0.78)
      .setInteractive();
    this.scrim.disableInteractive();

    const panelWidth = 380;
    const panelHeight = 334;
    const panelBg = scene.add
      .rectangle(cx, cy, panelWidth, panelHeight, 0x0a1326, 0.96)
      .setStrokeStyle(2, blue.accent, 0.92);

    const topAccent = scene.add.rectangle(
      cx,
      cy - panelHeight / 2 + 2,
      panelWidth - 4,
      3,
      orange.accent,
      0.9
    );

    const eyebrowText = scene.add
      .text(cx, cy - 128, 'SHIFT', {
        fontFamily: 'monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: blue.accentHex,
        letterSpacing: 6,
      })
      .setOrigin(0.5);

    const titleText = scene.add
      .text(cx, cy - 96, 'PAUSED', {
        fontFamily: 'monospace',
        fontSize: '32px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(0.5);

    const subtitleText = scene.add
      .text(cx, cy - 64, 'RUN SUSPENDED', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLORS.HUD_MUTED,
        letterSpacing: 3,
      })
      .setOrigin(0.5);

    this.buttons = [
      this.createButton('resume', cx, cy - 14, 224, 42, 'RESUME', {
        baseFill: 0x0d2140,
        hoverFill: 0x13335e,
        downFill: 0x1a467a,
        strokeColor: blue.accent,
        hoverTextColor: blue.accentHex,
      }),
      this.createButton('restart', cx, cy + 40, 224, 42, 'RESTART', {
        baseFill: 0x131d33,
        hoverFill: 0x1e2c4a,
        downFill: 0x283a5e,
        strokeColor: 0x4b6a96,
        hoverTextColor: '#e6ffff',
      }),
      this.createButton('menu', cx, cy + 94, 224, 42, 'MAIN MENU', {
        baseFill: 0x1f1410,
        hoverFill: 0x331f16,
        downFill: 0x452a1d,
        strokeColor: orange.accent,
        hoverTextColor: orange.accentHex,
      }),
    ];

    const hintText = scene.add
      .text(cx, cy + 140, 'Press ESC or P to resume', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    this.scene.input.on('pointerup', this.handleScenePointerUp, this);

    this.container.add([
      this.scrim,
      panelBg,
      topAccent,
      eyebrowText,
      titleText,
      subtitleText,
      ...this.buttons.flatMap((button) => [button.bg, button.label]),
      hintText,
    ]);
  }

  public show(): void {
    if (this.destroyed) {
      return;
    }
    this.activeButton = null;
    this.actionTriggered = false;
    for (const button of this.buttons) {
      this.resetButtonVisual(button);
      button.bg.setInteractive({ useHandCursor: true });
    }
    this.scrim.setInteractive();
    this.showTween?.stop();
    this.container.setVisible(true);
    if (this.scene?.tweens && typeof this.container.setAlpha === 'function') {
      this.container.setAlpha(0);
      this.showTween = this.scene.tweens.add({
        targets: this.container,
        alpha: 1,
        duration: 140,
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
    for (const button of this.buttons) {
      if (button.bg.scene) {
        button.bg.disableInteractive();
      }
    }
    if (this.scrim.scene) {
      this.scrim.disableInteractive();
    }
  }

  public isVisible(): boolean {
    return !this.destroyed && this.container.visible;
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

    for (const button of this.buttons) {
      if (button.bg.scene) {
        button.bg.removeAllListeners();
        button.bg.disableInteractive();
      }
    }

    if (this.scrim.scene) {
      this.scrim.disableInteractive();
    }

    if (this.container.scene) {
      this.container.destroy(true);
    }
  }

  private createButton(
    id: PauseButtonId,
    x: number,
    y: number,
    width: number,
    height: number,
    text: string,
    style: {
      baseFill: number;
      hoverFill: number;
      downFill: number;
      strokeColor: number;
      hoverTextColor: string;
    }
  ): PauseButtonRefs {
    const bg = this.scene.add
      .rectangle(x, y, width, height, style.baseFill, 1)
      .setStrokeStyle(2, style.strokeColor, 0.95)
      .setInteractive({ useHandCursor: true });
    bg.disableInteractive();

    const label = this.scene.add
      .text(x, y, text, {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(0.5);

    const refs: PauseButtonRefs = {
      id,
      bg,
      label,
      baseFill: style.baseFill,
      hoverFill: style.hoverFill,
      downFill: style.downFill,
      hoverTextColor: style.hoverTextColor,
    };

    bg.on('pointerover', () => {
      bg.setFillStyle(refs.hoverFill, 1);
      label.setColor(refs.hoverTextColor);
      if (typeof bg.setScale === 'function') {
        bg.setScale(1.03);
        label.setScale(1.03);
      }
    });

    bg.on('pointerout', () => {
      this.resetButtonVisual(refs);
    });

    bg.on('pointerdown', () => {
      this.activeButton = id;
      bg.setFillStyle(refs.downFill, 1);
      if (typeof bg.setScale === 'function') {
        bg.setScale(0.98);
        label.setScale(0.98);
      }
    });

    bg.on('pointerup', () => {
      this.activeButton = null;
      this.triggerAction(id);
    });

    return refs;
  }

  private resetButtonVisual(button: PauseButtonRefs): void {
    button.bg.setFillStyle(button.baseFill, 1);
    button.label.setColor('#e6ffff');
    if (typeof button.bg.setScale === 'function') {
      button.bg.setScale(1);
      button.label.setScale(1);
    }
  }

  private handleScenePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.activeButton || this.destroyed || !this.container.visible) {
      return;
    }
    const targetId = this.activeButton;
    this.activeButton = null;
    const button = this.buttons.find((entry) => entry.id === targetId);
    if (!button) {
      return;
    }

    const halfW = button.bg.width / 2 + 18;
    const halfH = button.bg.height / 2 + 18;
    if (
      Math.abs(pointer.x - button.bg.x) <= halfW &&
      Math.abs(pointer.y - button.bg.y) <= halfH
    ) {
      this.triggerAction(targetId);
    } else {
      this.resetButtonVisual(button);
    }
  }

  private triggerAction(id: PauseButtonId): void {
    if (this.destroyed || this.actionTriggered) {
      return;
    }
    this.actionTriggered = true;
    if (id === 'resume') {
      this.callbacks.onResume();
    } else if (id === 'restart') {
      this.callbacks.onRestart();
    } else {
      this.callbacks.onMainMenu();
    }
  }
}
