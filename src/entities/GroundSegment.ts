import Phaser from 'phaser';
import {
  DIMENSION_CONFIG,
  TEXTURE_KEYS,
  WORLD_CONFIG,
  type Dimension,
} from '../config/constants';

export class GroundSegment extends Phaser.GameObjects.TileSprite {
  private readonly oneWayBridge: boolean;

  constructor(
    scene: Phaser.Scene,
    leftX: number,
    width: number,
    worldStartX: number,
    initialDimension: Dimension = DIMENSION_CONFIG.INITIAL_DIMENSION,
    oneWayBridge = false
  ) {
    const safeWidth = Math.max(16, Math.round(width));
    const initialTexture =
      initialDimension === 'BLUE'
        ? TEXTURE_KEYS.GROUND_TILE
        : TEXTURE_KEYS.GROUND_TILE_ORANGE;

    super(
      scene,
      leftX,
      WORLD_CONFIG.GROUND_Y,
      safeWidth,
      WORLD_CONFIG.GROUND_HEIGHT,
      initialTexture
    );

    this.oneWayBridge = oneWayBridge;
    this.setOrigin(0, 0);
    this.setDepth(oneWayBridge ? 6 : 5);

    // Align tile pattern cleanly to world coordinates across gaps.
    const tileW = WORLD_CONFIG.GROUND_TILE_WIDTH;
    this.tilePositionX = ((worldStartX % tileW) + tileW) % tileW;

    scene.add.existing(this);
    scene.physics.add.existing(this, false);

    const body = this.getArcadeBody();
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.setFriction(0, 0);
    body.setVelocity(0, 0);
    body.moves = false;
    body.setSize(safeWidth, WORLD_CONFIG.GROUND_HEIGHT, false);
    if (oneWayBridge) {
      // Top-only support so temporary revival bridges never snag horizontally on normal ground seams.
      body.checkCollision.up = true;
      body.checkCollision.down = false;
      body.checkCollision.left = false;
      body.checkCollision.right = false;
      this.setAlpha(0.75);
    }
    body.updateFromGameObject();
  }

  public isOneWayBridge(): boolean {
    return this.oneWayBridge;
  }

  public getRightX(): number {
    return this.x + this.width;
  }

  public extendWidth(newWidth: number): void {
    const safeWidth = Math.max(16, Math.round(newWidth));
    if (safeWidth <= this.width) {
      return;
    }

    this.setSize(safeWidth, WORLD_CONFIG.GROUND_HEIGHT);
    const body = this.getArcadeBody();
    body.setSize(safeWidth, WORLD_CONFIG.GROUND_HEIGHT, false);
    body.updateFromGameObject();
  }

  public trimLeft(trimWidth: number): void {
    if (trimWidth <= 0 || trimWidth >= this.width - 32) {
      return;
    }

    const tileW = WORLD_CONFIG.GROUND_TILE_WIDTH;
    const quantizedTrim = Math.floor(trimWidth / tileW) * tileW;
    if (quantizedTrim <= 0 || quantizedTrim >= this.width - 32) {
      return;
    }

    const remainingWidth = this.width - quantizedTrim;
    this.x += quantizedTrim;
    this.setSize(remainingWidth, WORLD_CONFIG.GROUND_HEIGHT);
    const body = this.getArcadeBody();
    body.setSize(remainingWidth, WORLD_CONFIG.GROUND_HEIGHT, false);
    body.updateFromGameObject();
  }

  public scrollBy(deltaX: number): void {
    this.x -= deltaX;
    this.getArcadeBody().updateFromGameObject();
  }

  public setActiveDimension(activeDimension: Dimension): void {
    this.setTexture(
      activeDimension === 'BLUE'
        ? TEXTURE_KEYS.GROUND_TILE
        : TEXTURE_KEYS.GROUND_TILE_ORANGE
    );
  }

  private getArcadeBody(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body;
  }
}
