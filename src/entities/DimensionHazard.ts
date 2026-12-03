import Phaser from 'phaser';
import {
  DIMENSION_CONFIG,
  TEXTURE_KEYS,
  type Dimension,
  type HazardDimension,
} from '../config/constants';

export class DimensionHazard extends Phaser.GameObjects.TileSprite {
  private readonly dimension: HazardDimension;
  private isActiveForDimension = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    dimension: HazardDimension
  ) {
    const textureKey = DimensionHazard.getTextureKey(dimension);

    super(scene, x, y, width, DIMENSION_CONFIG.HAZARD_HEIGHT, textureKey);

    this.dimension = dimension;
    this.setOrigin(0.5, 0.5);

    scene.add.existing(this);
    scene.physics.add.existing(this, false);

    const insetX = DIMENSION_CONFIG.HAZARD_HITBOX_INSET_X;
    const hitboxWidth = Math.max(16, width - insetX * 2);
    const hitboxHeight = DIMENSION_CONFIG.HAZARD_HITBOX_HEIGHT;

    const body = this.getArcadeBody();
    body.setAllowGravity(false);
    body.setImmovable(true);
    // Driven deterministically via scrollBy() so ground and platform-mounted hazards
    // remain locked in step with their surroundings across all refresh rates.
    body.setVelocity(0, 0);
    body.moves = false;
    body.setSize(hitboxWidth, hitboxHeight, false);
    body.setOffset(insetX, DIMENSION_CONFIG.HAZARD_HEIGHT - hitboxHeight);
    body.updateFromGameObject();

    this.setActiveDimension(DIMENSION_CONFIG.INITIAL_DIMENSION);
  }

  public getDimension(): HazardDimension {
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
    const active =
      this.dimension === 'SHARED' || this.dimension === activeDimension;
    this.isActiveForDimension = active;

    const body = this.getArcadeBody();
    body.enable = true;
    body.checkCollision.none = !active;

    this.setAlpha(active ? 1 : 0.22);
    this.setDepth(active ? 7 : 3);
  }

  private static getTextureKey(dimension: HazardDimension): string {
    if (dimension === 'SHARED') {
      return TEXTURE_KEYS.HAZARD_SHARED;
    }

    return dimension === 'BLUE' ? TEXTURE_KEYS.HAZARD_BLUE : TEXTURE_KEYS.HAZARD_ORANGE;
  }

  private getArcadeBody(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body;
  }
}
