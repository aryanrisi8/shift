import Phaser from 'phaser';
import {
  DIMENSION_CONFIG,
  DIMENSION_PALETTES,
  PLAYER_CONFIG,
  TEXTURE_KEYS,
  type Dimension,
} from '../config/constants';

export class Player extends Phaser.Physics.Arcade.Sprite {
  private readonly anchorX: number;
  private readonly moveSpeed: number;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly burstEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly switchEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private jumpCount = 0;
  private wasGrounded = true;
  private jumpBufferRemainingMs = 0;
  private dead = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, TEXTURE_KEYS.PLAYER);

    this.anchorX = x;
    this.moveSpeed = PLAYER_CONFIG.HORIZONTAL_SPEED;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(10);

    const body = this.getArcadeBody();
    body.setSize(PLAYER_CONFIG.WIDTH, PLAYER_CONFIG.HEIGHT);
    body.setBounce(0, 0);
    body.setMaxVelocityY(1200);

    const initialAccent = DIMENSION_PALETTES[DIMENSION_CONFIG.INITIAL_DIMENSION].accent;

    this.glow = scene.add
      .image(x, y, TEXTURE_KEYS.PLAYER_GLOW)
      .setDepth(9)
      .setAlpha(0.55)
      .setTint(initialAccent)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.burstEmitter = scene.add.particles(0, 0, TEXTURE_KEYS.PARTICLE, {
      speed: { min: 45, max: 140 },
      angle: { min: 195, max: 345 },
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.85, end: 0 },
      lifespan: 220,
      tint: initialAccent,
      emitting: false,
    });
    this.burstEmitter.setDepth(11);

    this.switchEmitter = scene.add.particles(0, 0, TEXTURE_KEYS.PARTICLE, {
      speed: { min: 70, max: 165 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.85, end: 0 },
      alpha: { start: 0.9, end: 0 },
      lifespan: 170,
      tint: initialAccent,
      emitting: false,
    });
    this.switchEmitter.setDepth(11);
  }

  public isGrounded(): boolean {
    const body = this.getArcadeBody();
    return body.blocked.down || body.touching.down;
  }

  public requestJump(): boolean {
    if (this.dead) {
      return false;
    }
    this.jumpBufferRemainingMs = PLAYER_CONFIG.JUMP_BUFFER_MS;
    return this.tryConsumeJump();
  }

  public tryJump(): boolean {
    return this.requestJump();
  }

  public freezeOnDeath(): void {
    if (this.dead) {
      return;
    }

    this.dead = true;
    this.jumpBufferRemainingMs = 0;

    const body = this.getArcadeBody();
    body.setVelocity(0, 0);
    body.setAllowGravity(false);
    body.moves = false;
    body.checkCollision.none = true;

    this.glow.setAlpha(0.25);
  }

  private tryConsumeJump(): boolean {
    if (
      this.jumpBufferRemainingMs <= 0 ||
      !this.isGrounded() ||
      this.jumpCount >= PLAYER_CONFIG.MAX_JUMPS
    ) {
      return false;
    }

    this.setVelocityY(PLAYER_CONFIG.JUMP_VELOCITY);
    this.jumpCount += 1;
    this.jumpBufferRemainingMs = 0;
    this.emitFootBurst(7);
    return true;
  }

  public onDimensionSwitch(dimension: Dimension): void {
    const accent = DIMENSION_PALETTES[dimension].accent;
    this.glow.setTint(accent);
    this.burstEmitter.setParticleTint(accent);
    this.switchEmitter.setParticleTint(accent);
    this.switchEmitter.emitParticleAt(this.x, this.y, 10);
  }

  public update(deltaSeconds: number): void {
    if (this.dead) {
      return;
    }

    const body = this.getArcadeBody();
    const grounded = this.isGrounded();

    if (this.jumpBufferRemainingMs > 0) {
      this.jumpBufferRemainingMs = Math.max(0, this.jumpBufferRemainingMs - deltaSeconds * 1000);
    }

    if (grounded && body.velocity.y >= 0) {
      if (!this.wasGrounded) {
        this.emitFootBurst(5);
      }
      this.jumpCount = 0;
      this.setAngle(0);
      this.tryConsumeJump();
    } else if (!grounded) {
      const targetAngle = Phaser.Math.Clamp(body.velocity.y * 0.025, -14, 14);
      this.setAngle(Phaser.Math.Linear(this.angle, targetAngle, Math.min(1, deltaSeconds * 16)));
    }

    this.wasGrounded = grounded;

    // Keep player anchored horizontally unless actively blocked against a platform side.
    const blockedRight = body.touching.right || body.blocked.right;
    if (!blockedRight) {
      if (this.x < this.anchorX) {
        this.x = Math.min(this.anchorX, this.x + this.moveSpeed * 0.65 * deltaSeconds);
      } else {
        this.x = this.anchorX;
      }
    }
    this.setVelocityX(0);

    this.glow.setPosition(this.x, this.y);
    const pulse = 0.5 + 0.08 * Math.sin(this.scene.time.now * 0.008);
    this.glow.setAlpha(grounded ? pulse : pulse + 0.12);
  }

  public getSpeed(): number {
    return this.moveSpeed;
  }

  public override destroy(fromScene?: boolean): void {
    this.glow.destroy();
    this.burstEmitter.destroy();
    this.switchEmitter.destroy();
    super.destroy(fromScene);
  }

  private getArcadeBody(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  private emitFootBurst(count: number): void {
    const footY = this.y + PLAYER_CONFIG.HEIGHT / 2;
    this.burstEmitter.emitParticleAt(this.x, footY, count);
  }
}
