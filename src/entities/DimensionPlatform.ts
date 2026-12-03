import Phaser from 'phaser';
import {
  DIMENSION_CONFIG,
  TEXTURE_KEYS,
  type Dimension,
} from '../config/constants';

export class DimensionPlatform extends Phaser.GameObjects.TileSprite {
  private readonly dimension: Dimension;
  private isActiveForDimension = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    dimension: Dimension
  ) {
    const initialTexture =
      dimension === 'BLUE'
        ? TEXTURE_KEYS.PLATFORM_BLUE_ACTIVE
        : TEXTURE_KEYS.PLATFORM_ORANGE_ACTIVE;

    super(scene, x, y, width, DIMENSION_CONFIG.PLATFORM_HEIGHT, initialTexture);

    this.dimension = dimension;
    this.setOrigin(0.5, 0.5);

    scene.add.existing(this);
    scene.physics.add.existing(this, false);

    const body = this.getArcadeBody();
    body.setSize(width, DIMENSION_CONFIG.PLATFORM_HEIGHT);
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.setFriction(0, 0);
    // Driven deterministically via scrollBy() so visuals and physics stay 1:1 synced
    // with the scrolling ground regardless of frame rate or active dimension.
    body.setVelocity(0, 0);
    body.moves = false;
    body.updateFromGameObject();

    this.setActiveDimension(DIMENSION_CONFIG.INITIAL_DIMENSION);
  }

  public getDimension(): Dimension {
    return this.dimension;
  }

  public isDimensionActive(): boolean {
    return this.isActiveForDimension;
  }

  public scrollBy(deltaX: number): void {
    this.x -= deltaX;
    this.getArcadeBody().updateFromGameObject();
  }

  public setActiveDimension(activeDimension: Dimension): void {
    const active = this.dimension === activeDimension;
    this.isActiveForDimension = active;

    const body = this.getArcadeBody();
    body.enable = true;
    body.checkCollision.none = !active;

    const textureKey = this.getTextureKey(active);
    this.setTexture(textureKey);
    this.setAlpha(active ? 1 : 0.34);
    this.setDepth(active ? 6 : 4);
  }

  private getTextureKey(active: boolean): string {
    if (this.dimension === 'BLUE') {
      return active
        ? TEXTURE_KEYS.PLATFORM_BLUE_ACTIVE
        : TEXTURE_KEYS.PLATFORM_BLUE_INACTIVE;
    }

    return active
      ? TEXTURE_KEYS.PLATFORM_ORANGE_ACTIVE
      : TEXTURE_KEYS.PLATFORM_ORANGE_INACTIVE;
  }

  private getArcadeBody(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body;
  }
}
