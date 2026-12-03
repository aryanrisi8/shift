import Phaser from 'phaser';
import {
  BUFF_CONFIG,
  DIMENSION_CONFIG,
  DIMENSION_PALETTES,
  PLAYER_CONFIG,
  TEXTURE_KEYS,
  WORLD_CONFIG,
  type ActiveBuffType,
  type Dimension,
} from '../config/constants';

export interface PlayerBuffVisualState {
  activeBuff: ActiveBuffType | null;
  invincibilityRemainingMs: number;
  reviveProtectionRemainingMs: number;
}

export class Player extends Phaser.Physics.Arcade.Sprite {
  private readonly anchorX: number;
  private readonly moveSpeed: number;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly shieldAura: Phaser.GameObjects.Image;
  private readonly invincibleAura: Phaser.GameObjects.Image;
  private readonly wingLeft: Phaser.GameObjects.Image;
  private readonly wingRight: Phaser.GameObjects.Image;
  private readonly multiplierBadge: Phaser.GameObjects.Text;
  private readonly burstEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly switchEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly invincibleEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private activeBreakRing?: Phaser.GameObjects.Arc;
  private activeBreakTween?: Phaser.Tweens.Tween;

  private currentDimension: Dimension = DIMENSION_CONFIG.INITIAL_DIMENSION;
  private jumpCount = 0;
  private wasGrounded = true;
  private jumpBufferRemainingMs = 0;
  private dead = false;

  private displayedBuff: ActiveBuffType | null = null;
  private invincibilityWarnFlicker = false;
  private reviveFlicker = false;

  private wingsRescueActive = false;
  private wingsRescueLandingPhase = false;
  private wingsRescueElapsedMs = 0;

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

    this.shieldAura = scene.add
      .image(x, y, TEXTURE_KEYS.PLAYER_SHIELD_AURA)
      .setDepth(11)
      .setVisible(false);

    this.invincibleAura = scene.add
      .image(x, y, TEXTURE_KEYS.PLAYER_INVINCIBLE_AURA)
      .setDepth(12)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false);

    this.wingLeft = scene.add
      .image(x - 13, y, TEXTURE_KEYS.PLAYER_WING_LEFT)
      .setOrigin(1, 0.65)
      .setDepth(9.5)
      .setVisible(false);

    this.wingRight = scene.add
      .image(x + 13, y, TEXTURE_KEYS.PLAYER_WING_RIGHT)
      .setOrigin(0, 0.65)
      .setDepth(11.2)
      .setVisible(false);

    this.multiplierBadge = scene.add
      .text(x, y, '2X', {
        fontFamily: 'monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffd54f',
        stroke: '#1f1300',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(11.5)
      .setVisible(false);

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

    this.invincibleEmitter = scene.add.particles(0, 0, TEXTURE_KEYS.PARTICLE, {
      speedX: { min: -160, max: -70 },
      speedY: { min: -40, max: 40 },
      scale: { start: 0.95, end: 0 },
      alpha: { start: 0.9, end: 0 },
      lifespan: 260,
      frequency: 42,
      tint: [0xffe600, 0xfff59d, 0xffffff],
      emitting: false,
    });
    this.invincibleEmitter.setDepth(9.2);
  }

  public isGrounded(): boolean {
    const body = this.getArcadeBody();
    return body.blocked.down || body.touching.down;
  }

  public requestJump(): boolean {
    if (this.dead || this.wingsRescueActive) {
      return false;
    }
    this.jumpBufferRemainingMs = PLAYER_CONFIG.JUMP_BUFFER_MS;
    return this.tryConsumeJump();
  }

  public isWingsRescuing(): boolean {
    return this.wingsRescueActive;
  }

  public isWingsGlidePhase(): boolean {
    return this.wingsRescueActive && !this.wingsRescueLandingPhase;
  }

  public startWingsRescue(): void {
    if (this.dead || this.wingsRescueActive) {
      return;
    }

    this.wingsRescueActive = true;
    this.wingsRescueLandingPhase = false;
    this.wingsRescueElapsedMs = 0;
    this.jumpBufferRemainingMs = 0;
    this.jumpCount = 0;

    const body = this.getArcadeBody();
    body.setVelocity(0, 0);
    body.setAllowGravity(false);

    this.emitBurstTint(0x64ffda, 16);
    this.syncVisualVisibility();
  }

  public getWingsRescueElapsedMs(): number {
    return this.wingsRescueElapsedMs;
  }

  public transitionWingsRescueToLanding(): void {
    if (!this.wingsRescueActive || this.wingsRescueLandingPhase) {
      return;
    }

    this.wingsRescueLandingPhase = true;
    const body = this.getArcadeBody();
    body.setAllowGravity(true);
    body.setVelocityY(90);
  }

  public tryJump(): boolean {
    return this.requestJump();
  }

  public freezeOnDeath(): void {
    if (this.dead) {
      return;
    }

    this.dead = true;
    this.wingsRescueActive = false;
    this.wingsRescueLandingPhase = false;
    this.jumpBufferRemainingMs = 0;

    const body = this.getArcadeBody();
    body.setVelocity(0, 0);
    body.setAllowGravity(false);
    body.moves = false;
    body.checkCollision.none = true;

    this.glow.setAlpha(0.25);
    this.invincibleEmitter.stop();
    this.shieldAura.setVisible(false);
    this.invincibleAura.setVisible(false);
    this.wingLeft.setVisible(false);
    this.wingRight.setVisible(false);
    this.multiplierBadge.setVisible(false);
  }

  public reviveAt(x: number, y: number): void {
    this.dead = false;
    this.wingsRescueActive = false;
    this.wingsRescueLandingPhase = false;
    this.wingsRescueElapsedMs = 0;
    this.jumpBufferRemainingMs = 0;
    this.jumpCount = 0;
    this.wasGrounded = true;

    this.setPosition(x, y);
    this.setAngle(0);
    this.setAlpha(1);

    const body = this.getArcadeBody();
    body.enable = true;
    body.checkCollision.none = false;
    body.setAllowGravity(true);
    body.moves = true;
    body.setVelocity(0, 0);
    body.updateFromGameObject();

    this.glow.setPosition(x, y);
    this.glow.setAlpha(0.6);
    this.syncVisualPositions(0);
    this.syncVisualVisibility();
  }

  public syncBuffVisuals(state: PlayerBuffVisualState): void {
    this.displayedBuff = state.activeBuff;
    this.invincibilityWarnFlicker =
      state.activeBuff === 'INVINCIBILITY' && state.invincibilityRemainingMs <= 900;
    this.reviveFlicker = state.reviveProtectionRemainingMs > 0;

    this.syncVisualVisibility();
  }

  public playShieldBreakEffect(): void {
    this.emitBurstTint(0x29b6ff, 18);
    this.activeBreakTween?.stop();
    this.activeBreakRing?.destroy();

    const ring = this.scene.add
      .circle(this.x, this.y, 24, 0x29b6ff, 0.25)
      .setStrokeStyle(2.5, 0x80d8ff, 0.95)
      .setDepth(13);
    this.activeBreakRing = ring;

    this.activeBreakTween = this.scene.tweens.add({
      targets: ring,
      scale: 1.65,
      alpha: 0,
      duration: 220,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        ring.destroy();
        if (this.activeBreakRing === ring) {
          this.activeBreakRing = undefined;
        }
        this.activeBreakTween = undefined;
      },
    });
  }

  private syncVisualVisibility(): void {
    if (this.dead) {
      this.shieldAura.setVisible(false);
      this.invincibleAura.setVisible(false);
      this.wingLeft.setVisible(false);
      this.wingRight.setVisible(false);
      this.multiplierBadge.setVisible(false);
      this.invincibleEmitter.stop();
      return;
    }

    const showShield = this.displayedBuff === 'SHIELD';
    const showInvincible = this.displayedBuff === 'INVINCIBILITY';
    const showMultiplier = this.displayedBuff === 'MULTIPLIER_2X';
    const showWings = this.displayedBuff === 'WINGS' || this.wingsRescueActive;

    this.shieldAura.setVisible(showShield);
    this.invincibleAura.setVisible(showInvincible);
    this.multiplierBadge.setVisible(showMultiplier);
    this.wingLeft.setVisible(showWings);
    this.wingRight.setVisible(showWings);

    if (showInvincible) {
      this.glow.setTint(0xffe600);
      if (!this.invincibleEmitter.emitting) {
        this.invincibleEmitter.start();
      }
    } else {
      if (this.invincibleEmitter.emitting) {
        this.invincibleEmitter.stop();
      }
      if (showMultiplier) {
        this.glow.setTint(0xffd54f);
      } else if (showShield) {
        this.glow.setTint(0x29b6ff);
      } else if (showWings) {
        this.glow.setTint(0x64ffda);
      } else {
        this.glow.setTint(DIMENSION_PALETTES[this.currentDimension].accent);
      }
    }

    if (!this.invincibilityWarnFlicker && !this.reviveFlicker) {
      this.setAlpha(1);
    }
  }

  public emitBurstTint(tint: number, count = 12): void {
    this.switchEmitter.setParticleTint(tint);
    this.switchEmitter.emitParticleAt(this.x, this.y, count);
    this.switchEmitter.setParticleTint(DIMENSION_PALETTES[this.currentDimension].accent);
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
    this.currentDimension = dimension;
    const accent = DIMENSION_PALETTES[dimension].accent;
    if (this.displayedBuff === null) {
      this.glow.setTint(accent);
    }
    this.burstEmitter.setParticleTint(accent);
    this.switchEmitter.setParticleTint(accent);
    this.switchEmitter.emitParticleAt(this.x, this.y, 10);
  }

  public update(deltaSeconds: number): void {
    if (this.dead) {
      return;
    }

    const body = this.getArcadeBody();

    if (this.wingsRescueActive) {
      this.wingsRescueElapsedMs += deltaSeconds * 1000;

      if (!this.wingsRescueLandingPhase) {
        const targetCruiseY =
          WORLD_CONFIG.GROUND_Y - BUFF_CONFIG.WINGS_RESCUE_CRUISE_OFFSET_Y;
        if (this.y > targetCruiseY) {
          this.y = Math.max(targetCruiseY, this.y - 380 * deltaSeconds);
        } else {
          this.y = Phaser.Math.Linear(this.y, targetCruiseY, Math.min(1, deltaSeconds * 10));
        }

        if (this.x < this.anchorX) {
          this.x = Math.min(this.anchorX, this.x + this.moveSpeed * 0.75 * deltaSeconds);
        }
        body.setVelocity(0, 0);
        body.updateFromGameObject();
        this.setAngle(-8);
      } else {
        this.setVelocityX(0);
        const grounded = this.isGrounded();
        if (grounded && body.velocity.y >= 0) {
          this.wingsRescueActive = false;
          this.wingsRescueLandingPhase = false;
          this.jumpCount = 0;
          this.wasGrounded = true;
          this.setAngle(0);
          this.emitFootBurst(7);
          this.syncVisualVisibility();
        } else {
          this.setAngle(Phaser.Math.Linear(this.angle, 6, Math.min(1, deltaSeconds * 10)));
        }
      }

      this.syncVisualPositions(deltaSeconds);
      return;
    }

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

    this.syncVisualPositions(deltaSeconds, grounded);
  }

  private syncVisualPositions(deltaSeconds: number, grounded = false): void {
    const now = this.scene.time.now;
    this.glow.setPosition(this.x, this.y);
    const pulse = 0.5 + 0.08 * Math.sin(now * 0.008);
    this.glow.setAlpha(grounded ? pulse : pulse + 0.12);

    if (this.displayedBuff === 'INVINCIBILITY') {
      this.invincibleAura.setPosition(this.x, this.y);
      this.invincibleAura.rotation += deltaSeconds * 4.6;
      const flicker = this.invincibilityWarnFlicker
        ? 0.45 + 0.45 * Math.sin(now * 0.03)
        : 0.88 + 0.12 * Math.sin(now * 0.016);
      this.invincibleAura.setAlpha(flicker);
      this.invincibleAura.setScale(1 + 0.04 * Math.sin(now * 0.015));
      this.invincibleEmitter.setPosition(this.x - 10, this.y);
      this.setAlpha(this.invincibilityWarnFlicker ? Math.max(0.65, flicker) : 1);
    } else {
      if (this.reviveFlicker) {
        this.setAlpha(0.55 + 0.45 * Math.sin(now * 0.035));
      } else {
        this.setAlpha(1);
      }

      if (this.displayedBuff === 'SHIELD') {
        this.shieldAura.setPosition(this.x, this.y);
        this.shieldAura.setAlpha(0.8 + 0.16 * Math.sin(now * 0.01));
        this.shieldAura.setScale(1 + 0.03 * Math.sin(now * 0.009));
      } else if (this.displayedBuff === 'MULTIPLIER_2X') {
        this.multiplierBadge.setPosition(this.x, this.y);
        this.multiplierBadge.setAngle(this.angle);
      }
    }

    if (this.displayedBuff === 'WINGS' || this.wingsRescueActive) {
      const wingScale = this.wingsRescueActive ? 1.38 : 1;
      const flapSpeed = this.wingsRescueActive ? 0.03 : 0.014;
      const flapAmp = this.wingsRescueActive ? 24 : 13;
      const flap = Math.sin(now * flapSpeed) * flapAmp;

      this.wingLeft.setPosition(this.x - 13, this.y + 1);
      this.wingRight.setPosition(this.x + 13, this.y + 1);
      this.wingLeft.setScale(wingScale);
      this.wingRight.setScale(wingScale);
      this.wingLeft.setAngle(this.angle - flap);
      this.wingRight.setAngle(this.angle + flap);
    }
  }

  public getSpeed(): number {
    return this.moveSpeed;
  }

  public override destroy(fromScene?: boolean): void {
    this.activeBreakTween?.stop();
    this.activeBreakRing?.destroy();
    this.glow.destroy();
    this.shieldAura.destroy();
    this.invincibleAura.destroy();
    this.wingLeft.destroy();
    this.wingRight.destroy();
    this.multiplierBadge.destroy();
    this.burstEmitter.destroy();
    this.switchEmitter.destroy();
    this.invincibleEmitter.destroy();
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
