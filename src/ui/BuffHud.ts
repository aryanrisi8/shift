import Phaser from 'phaser';
import {
  GAME_CONFIG,
  TEXTURE_KEYS,
  type ActiveBuffType,
} from '../config/constants';
import { BuffManager } from '../systems/BuffManager';

interface BuffTheme {
  label: string;
  colorHex: string;
  accent: number;
  bg: number;
  textureKey: string;
}

const BUFF_THEMES: Record<ActiveBuffType, BuffTheme> = {
  SHIELD: {
    label: 'SHIELD',
    colorHex: '#29b6ff',
    accent: 0x29b6ff,
    bg: 0x0a1e3a,
    textureKey: TEXTURE_KEYS.COLLECTIBLE_SHIELD,
  },
  INVINCIBILITY: {
    label: 'INVINCIBLE',
    colorHex: '#ffe600',
    accent: 0xffe600,
    bg: 0x262104,
    textureKey: TEXTURE_KEYS.COLLECTIBLE_INVINCIBILITY,
  },
  MULTIPLIER_2X: {
    label: '2X SCORE',
    colorHex: '#ffd54f',
    accent: 0xffd54f,
    bg: 0x291c05,
    textureKey: TEXTURE_KEYS.COLLECTIBLE_2X,
  },
  WINGS: {
    label: 'WINGS',
    colorHex: '#64ffda',
    accent: 0x64ffda,
    bg: 0x072622,
    textureKey: TEXTURE_KEYS.COLLECTIBLE_WINGS,
  },
};

const BAR_MAX_WIDTH = 166;

export class BuffHud {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly cardBg: Phaser.GameObjects.Rectangle;
  private readonly icon: Phaser.GameObjects.Image;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly valueText: Phaser.GameObjects.Text;
  private readonly barTrack: Phaser.GameObjects.Rectangle;
  private readonly barFill: Phaser.GameObjects.Rectangle;

  private pulseTween?: Phaser.Tweens.Tween;
  private lastVisualKey = '';
  private destroyed = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const rightX = GAME_CONFIG.WIDTH - 18;
    const width = 184;
    const height = 40;
    const topY = 58;
    const leftX = rightX - width;
    const centerX = leftX + width / 2;
    const centerY = topY + height / 2;

    this.container = scene.add.container(0, 0).setDepth(20);
    if (typeof this.container.setScrollFactor === 'function') {
      this.container.setScrollFactor(0);
    }

    this.cardBg = scene.add
      .rectangle(centerX, centerY, width, height, 0x0a1326, 0.85)
      .setStrokeStyle(1.5, 0x1d365c, 0.7);

    this.icon = scene.add
      .image(leftX + 18, topY + 17, TEXTURE_KEYS.COLLECTIBLE_SHIELD)
      .setDisplaySize(22, 22)
      .setVisible(false);

    this.titleText = scene.add
      .text(leftX + 35, topY + 8, 'EMPTY SLOT', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#5a7694',
      })
      .setOrigin(0, 0);

    this.valueText = scene.add
      .text(rightX - 9, topY + 8, '', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#e6ffff',
      })
      .setOrigin(1, 0);

    this.barTrack = scene.add
      .rectangle(leftX + 9, topY + 31, BAR_MAX_WIDTH, 4, 0x102244, 0.9)
      .setOrigin(0, 0.5)
      .setVisible(false);

    this.barFill = scene.add
      .rectangle(leftX + 9, topY + 31, BAR_MAX_WIDTH, 4, 0xffe600, 1)
      .setOrigin(0, 0.5)
      .setVisible(false);

    this.container.add([
      this.cardBg,
      this.icon,
      this.titleText,
      this.valueText,
      this.barTrack,
      this.barFill,
    ]);
  }

  public sync(buffManager: BuffManager): void {
    if (this.destroyed) {
      return;
    }

    const active = buffManager.getActiveBuff();
    const timed = buffManager.getActiveTimedProgress();
    const reviveMs = buffManager.getReviveProtectionRemainingMs();

    const pending = Boolean(timed?.pendingExpiration);
    const lowTimed = Boolean(timed && !pending && timed.remainingMs <= 1200);

    // Update smooth bar width first using exact BuffManager time without touching text needlessly.
    if (timed) {
      this.barTrack.setVisible(true);
      this.barFill.setVisible(true);
      if (pending) {
        this.barFill.width = BAR_MAX_WIDTH;
      } else {
        const ratio = Math.max(0, Math.min(1, timed.remainingMs / timed.totalMs));
        this.barFill.width = Math.max(2, BAR_MAX_WIDTH * ratio);
      }
      if (lowTimed || pending) {
        const pulseA = 0.55 + 0.45 * Math.sin((this.scene?.time?.now ?? 0) * 0.02);
        this.barFill.setAlpha(pulseA);
      } else {
        this.barFill.setAlpha(1);
      }
    } else if (active === null && reviveMs > 0) {
      const ratio = Math.max(0, Math.min(1, reviveMs / 3000));
      this.barTrack.setVisible(true);
      this.barFill.setVisible(true);
      this.barFill.width = Math.max(2, BAR_MAX_WIDTH * ratio);
      this.barFill.setAlpha(1);
    } else {
      this.barTrack.setVisible(false);
      this.barFill.setVisible(false);
    }

    const timedTenths = timed && !pending ? Math.ceil(timed.remainingMs / 100) : 0;
    const reviveTenths = active === null && reviveMs > 0 ? Math.ceil(reviveMs / 100) : 0;
    const key = `${active ?? 'NONE'}|${timedTenths}|${pending ? 'P' : 'A'}|${reviveTenths}`;
    if (key === this.lastVisualKey) {
      return;
    }
    this.lastVisualKey = key;

    if (active === null) {
      if (reviveTenths > 0) {
        this.container.setAlpha(1);
        this.cardBg.setFillStyle(0x16263b, 0.9);
        this.cardBg.setStrokeStyle(1.5, 0xffffff, 0.85);
        this.icon.setVisible(false);
        this.titleText.setPosition(GAME_CONFIG.WIDTH - 18 - 175, 66);
        this.titleText.setText('REVIVE SHIELD').setColor('#ffffff');
        this.valueText.setText(`${(reviveTenths / 10).toFixed(1)}s`).setColor('#ffffff');
        this.barFill.setFillStyle(0xffffff, 1);
      } else {
        this.container.setAlpha(0.58);
        this.cardBg.setFillStyle(0x0a1326, 0.72);
        this.cardBg.setStrokeStyle(1, 0x1c355c, 0.7);
        this.icon.setVisible(false);
        this.titleText.setPosition(GAME_CONFIG.WIDTH - 18 - 175, 70);
        this.titleText.setText('NO ACTIVE BUFF').setColor('#5a7694');
        this.valueText.setText('');
      }
      return;
    }

    const theme = BUFF_THEMES[active];
    this.container.setAlpha(1);
    this.cardBg.setFillStyle(theme.bg, 0.92);
    this.cardBg.setStrokeStyle(1.5, pending ? 0xffab40 : theme.accent, 0.95);
    this.icon.setTexture(theme.textureKey).setVisible(true);
    this.titleText.setPosition(GAME_CONFIG.WIDTH - 18 - 184 + 35, 66);
    this.titleText.setText(theme.label).setColor(theme.colorHex);
    this.barFill.setFillStyle(pending ? 0xffab40 : theme.accent, 1);

    if (active === 'SHIELD') {
      this.valueText.setText('1 HIT').setColor(theme.colorHex);
    } else if (active === 'WINGS') {
      this.valueText.setText('1 RESCUE').setColor(theme.colorHex);
    } else if (pending) {
      this.valueText.setText('SAFE EXIT').setColor('#ffab40');
    } else {
      this.valueText.setText(`${(timedTenths / 10).toFixed(1)}s`).setColor(theme.colorHex);
    }
  }

  public pulseActivation(): void {
    if (this.destroyed || !this.scene?.tweens || !this.container.scene) {
      return;
    }
    this.pulseTween?.stop();
    if (typeof this.cardBg.setScale === 'function') {
      this.cardBg.setScale(1.04, 1.08);
      this.pulseTween = this.scene.tweens.add({
        targets: this.cardBg,
        scaleX: 1,
        scaleY: 1,
        duration: 160,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          this.pulseTween = undefined;
        },
      });
    }
  }

  public setVisible(visible: boolean): void {
    this.container.setVisible(visible);
    if (visible) {
      this.lastVisualKey = '';
    }
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.pulseTween?.stop();
    this.pulseTween = undefined;
    if (this.container.scene) {
      this.container.destroy(true);
    }
  }
}
