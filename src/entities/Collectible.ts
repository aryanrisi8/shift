import Phaser from 'phaser';
import {
  COLLECTIBLE_CONFIG,
  TEXTURE_KEYS,
  type CollectibleType,
} from '../config/constants';

export class Collectible extends Phaser.Physics.Arcade.Sprite {
  private readonly collectibleType: CollectibleType;
  private readonly baseY: number;
  private readonly hoverPhase: number;
  private collected = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    type: CollectibleType,
    hoverPhase = 0
  ) {
    super(scene, x, y, Collectible.getTextureKey(type));

    this.collectibleType = type;
    this.baseY = y;
    this.hoverPhase = hoverPhase;

    this.setOrigin(0.5, 0.5);
    this.setDepth(8);

    scene.add.existing(this);
    scene.physics.add.existing(this, false);

    const size = COLLECTIBLE_CONFIG.HITBOX_SIZE;
    const offset = (COLLECTIBLE_CONFIG.SIZE - size) / 2;
    const body = this.getArcadeBody();
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.setVelocity(0, 0);
    body.moves = false;
    body.setSize(size, size, false);
    body.setOffset(offset, offset);
    body.updateFromGameObject();
  }

  public getCollectibleType(): CollectibleType {
    return this.collectibleType;
  }

  public isCollected(): boolean {
    return this.collected;
  }

  public tryCollect(): boolean {
    if (this.collected) {
      return false;
    }

    this.collected = true;
    const body = this.getArcadeBody();
    body.checkCollision.none = true;
    body.enable = false;
    this.setVisible(false);
    return true;
  }

  public scrollBy(deltaX: number, elapsedMs = 0): void {
    this.x -= deltaX;
    if (!this.collected) {
      this.y =
        this.baseY +
        Math.sin(elapsedMs * COLLECTIBLE_CONFIG.HOVER_SPEED_RAD + this.hoverPhase) *
          COLLECTIBLE_CONFIG.HOVER_AMPLITUDE_PX;
      this.getArcadeBody().updateFromGameObject();
    }
  }

  public static getTextureKey(type: CollectibleType): string {
    switch (type) {
      case 'HEART':
        return TEXTURE_KEYS.COLLECTIBLE_HEART;
      case 'SHIELD':
        return TEXTURE_KEYS.COLLECTIBLE_SHIELD;
      case 'INVINCIBILITY':
        return TEXTURE_KEYS.COLLECTIBLE_INVINCIBILITY;
      case 'MULTIPLIER_2X':
        return TEXTURE_KEYS.COLLECTIBLE_2X;
      case 'WINGS':
        return TEXTURE_KEYS.COLLECTIBLE_WINGS;
      case 'MYSTERY':
        return TEXTURE_KEYS.COLLECTIBLE_MYSTERY;
    }
  }

  private getArcadeBody(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body;
  }
}
