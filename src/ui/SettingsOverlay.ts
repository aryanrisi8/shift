import Phaser from 'phaser';
import {
  COLORS,
  DIMENSION_PALETTES,
  GAME_CONFIG,
} from '../config/constants';
import type { SettingKey, SettingsManager } from '../systems/SettingsManager';

interface SettingRowRefs {
  key: SettingKey;
  bg: Phaser.GameObjects.Rectangle;
  badgeBg: Phaser.GameObjects.Rectangle;
  badgeText: Phaser.GameObjects.Text;
}

export class SettingsOverlay {
  private readonly scene: Phaser.Scene;
  private readonly settingsManager: SettingsManager;
  private readonly onClose: () => void;

  private readonly container: Phaser.GameObjects.Container;
  private readonly scrim: Phaser.GameObjects.Rectangle;
  private readonly rows: SettingRowRefs[] = [];
  private readonly closeButtonBg: Phaser.GameObjects.Rectangle;
  private readonly closeButtonText: Phaser.GameObjects.Text;

  private activePressTarget: Phaser.GameObjects.Rectangle | null = null;
  private showTween?: Phaser.Tweens.Tween;
  private visible = false;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    settingsManager: SettingsManager,
    onClose: () => void
  ) {
    this.scene = scene;
    this.settingsManager = settingsManager;
    this.onClose = onClose;

    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;
    const blue = DIMENSION_PALETTES.BLUE;
    const orange = DIMENSION_PALETTES.ORANGE;

    this.container = scene.add.container(0, 0).setDepth(45).setVisible(false);
    if (typeof this.container.setScrollFactor === 'function') {
      this.container.setScrollFactor(0);
    }

    this.scrim = scene.add
      .rectangle(cx, cy, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT, 0x050914, 0.86)
      .setInteractive();
    this.scrim.disableInteractive();

    const panelWidth = 440;
    const panelHeight = 320;
    const panelBg = scene.add
      .rectangle(cx, cy, panelWidth, panelHeight, 0x0a1326, 0.98)
      .setStrokeStyle(2, blue.accent, 0.95);

    const topAccent = scene.add.rectangle(
      cx,
      cy - panelHeight / 2 + 2,
      panelWidth - 4,
      3,
      orange.accent,
      0.9
    );

    const headerText = scene.add
      .text(cx, cy - 122, 'SETTINGS', {
        fontFamily: 'monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(0.5);

    const subText = scene.add
      .text(cx, cy - 94, 'Saved automatically for this and future runs', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: COLORS.HUD_MUTED,
      })
      .setOrigin(0.5);

    const defs: ReadonlyArray<{ key: SettingKey; label: string; y: number }> = [
      { key: 'screenShake', label: 'SCREEN SHAKE', y: cy - 44 },
      { key: 'particleEffects', label: 'PARTICLE EFFECTS', y: cy + 6 },
      { key: 'backgroundEffects', label: 'BACKGROUND EFFECTS', y: cy + 56 },
    ];

    const rowItems: Phaser.GameObjects.GameObject[] = [];
    for (const def of defs) {
      const rowBg = scene.add
        .rectangle(cx, def.y, 372, 40, 0x0f1d38, 0.95)
        .setStrokeStyle(1.5, 0x1d365c, 0.95)
        .setInteractive({ useHandCursor: true });
      rowBg.disableInteractive();

      const labelText = scene.add
        .text(cx - 168, def.y, def.label, {
          fontFamily: 'monospace',
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#e6ffff',
        })
        .setOrigin(0, 0.5);

      const badgeBg = scene.add
        .rectangle(cx + 136, def.y, 70, 26, 0x0a2942, 1)
        .setStrokeStyle(1.5, blue.accent, 0.95);

      const badgeText = scene.add
        .text(cx + 136, def.y, 'ON', {
          fontFamily: 'monospace',
          fontSize: '13px',
          fontStyle: 'bold',
          color: blue.accentHex,
        })
        .setOrigin(0.5);

      rowBg.on('pointerover', () => {
        rowBg.setStrokeStyle(1.5, blue.accent, 0.95);
        rowBg.setFillStyle(0x13274a, 1);
      });
      rowBg.on('pointerout', () => {
        rowBg.setStrokeStyle(1.5, 0x1d365c, 0.95);
        rowBg.setFillStyle(0x0f1d38, 0.95);
      });
      rowBg.on('pointerdown', () => {
        this.activePressTarget = rowBg;
        rowBg.setFillStyle(0x183462, 1);
      });
      rowBg.on('pointerup', () => {
        this.activePressTarget = null;
        rowBg.setFillStyle(0x13274a, 1);
        this.handleToggleRow(def.key);
      });

      this.rows.push({
        key: def.key,
        bg: rowBg,
        badgeBg,
        badgeText,
      });
      rowItems.push(rowBg, labelText, badgeBg, badgeText);
    }

    this.closeButtonBg = scene.add
      .rectangle(cx, cy + 116, 176, 40, 0x0d2140, 1)
      .setStrokeStyle(2, orange.accent, 0.95)
      .setInteractive({ useHandCursor: true });
    this.closeButtonBg.disableInteractive();

    this.closeButtonText = scene.add
      .text(cx, cy + 116, 'CLOSE', {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffe0b2',
      })
      .setOrigin(0.5);

    this.closeButtonBg.on('pointerover', this.handleCloseOver, this);
    this.closeButtonBg.on('pointerout', this.handleCloseOut, this);
    this.closeButtonBg.on('pointerdown', this.handleCloseDown, this);
    this.closeButtonBg.on('pointerup', this.handleCloseUp, this);
    this.scene.input.on('pointerup', this.handleScenePointerUp, this);

    this.container.add([
      this.scrim,
      panelBg,
      topAccent,
      headerText,
      subText,
      ...rowItems,
      this.closeButtonBg,
      this.closeButtonText,
    ]);

    this.syncValues();
  }

  public isOpen(): boolean {
    return this.visible && !this.destroyed;
  }

  public show(): void {
    if (this.destroyed) {
      return;
    }
    this.visible = true;
    this.activePressTarget = null;
    this.syncValues();
    this.handleCloseOut();
    this.scrim.setInteractive();
    for (const row of this.rows) {
      row.bg.setInteractive({ useHandCursor: true });
    }
    this.closeButtonBg.setInteractive({ useHandCursor: true });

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
    if (this.destroyed || !this.visible) {
      return;
    }
    this.visible = false;
    this.activePressTarget = null;
    this.showTween?.stop();
    this.showTween = undefined;
    this.container.setVisible(false);

    if (this.scrim.scene) {
      this.scrim.disableInteractive();
    }
    for (const row of this.rows) {
      if (row.bg.scene) {
        row.bg.disableInteractive();
      }
    }
    if (this.closeButtonBg.scene) {
      this.closeButtonBg.disableInteractive();
    }
  }

  public syncValues(): void {
    if (this.destroyed) {
      return;
    }
    const current = this.settingsManager.getSettings();
    const blue = DIMENSION_PALETTES.BLUE;

    for (const row of this.rows) {
      const enabled = current[row.key];
      row.badgeText.setText(enabled ? 'ON' : 'OFF');
      row.badgeText.setColor(enabled ? blue.accentHex : COLORS.HUD_MUTED);
      row.badgeBg.setFillStyle(enabled ? 0x0a2942 : 0x151e30, 1);
      row.badgeBg.setStrokeStyle(
        1.5,
        enabled ? blue.accent : 0x3b4d6b,
        enabled ? 0.95 : 0.85
      );
    }
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.visible = false;
    this.activePressTarget = null;
    this.showTween?.stop();
    this.showTween = undefined;

    if (this.scene?.input) {
      this.scene.input.off('pointerup', this.handleScenePointerUp, this);
    }
    for (const row of this.rows) {
      if (row.bg.scene) {
        row.bg.removeAllListeners?.();
        row.bg.disableInteractive();
      }
    }
    if (this.closeButtonBg.scene) {
      this.closeButtonBg.off('pointerover', this.handleCloseOver, this);
      this.closeButtonBg.off('pointerout', this.handleCloseOut, this);
      this.closeButtonBg.off('pointerdown', this.handleCloseDown, this);
      this.closeButtonBg.off('pointerup', this.handleCloseUp, this);
      this.closeButtonBg.disableInteractive();
    }
    if (this.scrim.scene) {
      this.scrim.disableInteractive();
    }
    if (this.container.scene) {
      this.container.destroy(true);
    }
  }

  private handleToggleRow(key: SettingKey): void {
    if (!this.visible || this.destroyed) {
      return;
    }
    this.settingsManager.toggleSetting(key);
    this.syncValues();
  }

  private handleCloseOver(): void {
    this.closeButtonBg.setFillStyle(0x472110, 1);
    this.closeButtonText.setColor(DIMENSION_PALETTES.ORANGE.accentHex);
    if (typeof this.closeButtonBg.setScale === 'function') {
      this.closeButtonBg.setScale(1.03);
      this.closeButtonText.setScale(1.03);
    }
  }

  private handleCloseOut(): void {
    this.closeButtonBg.setFillStyle(0x26120a, 1);
    this.closeButtonText.setColor('#ffe0b2');
    if (typeof this.closeButtonBg.setScale === 'function') {
      this.closeButtonBg.setScale(1);
      this.closeButtonText.setScale(1);
    }
  }

  private handleCloseDown(): void {
    this.activePressTarget = this.closeButtonBg;
    this.closeButtonBg.setFillStyle(0x5e2c15, 1);
  }

  private handleCloseUp(): void {
    this.activePressTarget = null;
    this.triggerClose();
  }

  private handleScenePointerUp(pointer: Phaser.Input.Pointer): void {
    const target = this.activePressTarget;
    if (!target || !this.visible || this.destroyed) {
      return;
    }
    this.activePressTarget = null;

    const halfW = target.width / 2 + 16;
    const halfH = target.height / 2 + 16;
    if (
      Math.abs(pointer.x - target.x) <= halfW &&
      Math.abs(pointer.y - target.y) <= halfH
    ) {
      if (target === this.closeButtonBg) {
        this.triggerClose();
      } else {
        const row = this.rows.find((r) => r.bg === target);
        if (row) {
          this.handleToggleRow(row.key);
        }
      }
    } else if (target === this.closeButtonBg) {
      this.handleCloseOut();
    }
  }

  private triggerClose(): void {
    if (!this.visible || this.destroyed) {
      return;
    }
    this.hide();
    this.onClose();
  }
}
