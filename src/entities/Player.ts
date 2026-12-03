import Phaser from 'phaser';
import {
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
  invincibilityPendingExpiration: boolean;
  reviveProtectionRemainingMs: number;
}

export class Player extends Phaser.Physics.Arcade.Sprite {
  private readonly anchorX: number;
  private moveSpeed: number;
  private readonly bodyVisual: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly shieldAura: Phaser.GameObjects.Image;
  private readonly invincibleAura: Phaser.GameObjects.Image;
  private readonly wingLeft: Phaser.GameObjects.Image;
  private readonly wingRight: Phaser.GameObjects.Image;
  private readonly multiplierBadge: Phaser.GameObjects.Text;
  private readonly burstEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly switchEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly invincibleEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly fxRing: Phaser.GameObjects.Arc;
  private activeRingTween?: Phaser.Tweens.Tween;
  private onLandCallback?: (impactSpeed: number, footX: number, footY: number) => void;

  private currentDimension: Dimension = DIMENSION_CONFIG.INITIAL_DIMENSION;
  private jumpCount = 0;
  private wasGrounded = true;
  private jumpBufferRemainingMs = 0;
  private dead = false;

  private visualScaleX = 1;
  private visualScaleY = 1;
  private maxAirborneVy = 0;
  private fallingTintActive = false;
  private fallSparkCooldownMs = 0;

  private displayedBuff: ActiveBuffType | null = null;
  private invincibilityWarnFlicker = false;
  private reviveFlicker = false;
  private particlesEnabled = true;
  private paused = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, TEXTURE_KEYS.PLAYER);

    this.anchorX = x;
    this.moveSpeed = PLAYER_CONFIG.HORIZONTAL_SPEED;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    // Keep physics Sprite visually hidden so squash/stretch never mutates the 32x32 Arcade body.
    this.setDepth(10);
    this.setVisible(false);

    const body = this.getArcadeBody();
    body.setSize(PLAYER_CONFIG.WIDTH, PLAYER_CONFIG.HEIGHT);
    body.setBounce(0, 0);
    body.setMaxVelocityY(1200);

    const initialAccent = DIMENSION_PALETTES[DIMENSION_CONFIG.INITIAL_DIMENSION].accent;

    this.bodyVisual = scene.add
      .image(x, y, TEXTURE_KEYS.PLAYER)
      .setDepth(10);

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

    // Subtle rotating outer energy aura that keeps the player core readable.
    this.invincibleAura = scene.add
      .image(x, y, TEXTURE_KEYS.PLAYER_INVINCIBLE_AURA)
      .setDepth(9.4)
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
      .text(x, y - 24, '2X', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffd54f',
        stroke: '#1f1300',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(11.5)
      .setVisible(false);

    this.fxRing = scene.add
      .circle(x, y, 22, 0xffffff, 0.14)
      .setStrokeStyle(2, 0xffffff, 0.9)
      .setDepth(12.5)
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

  public setOnLandCallback(
    cb?: (impactSpeed: number, footX: number, footY: number) => void
  ): void {
    this.onLandCallback = cb;
  }

  public isGrounded(): boolean {
    const body = this.getArcadeBody();
    return body.blocked.down || body.touching.down;
  }

  public isGroundedOnGroundSurface(): boolean {
    if (!this.isGrounded()) {
      return false;
    }
    const body = this.getArcadeBody();
    const expectedGroundCenterY = WORLD_CONFIG.GROUND_Y - PLAYER_CONFIG.HEIGHT / 2;
    return (
      Math.abs(body.velocity.y) <= 5 &&
      this.y >= expectedGroundCenterY - 4 &&
      this.y <= expectedGroundCenterY + 4
    );
  }

  public isFallingOrAirborne(): boolean {
    const body = this.getArcadeBody();
    return !this.isGrounded() || body.velocity.y > 5;
  }

  public isDead(): boolean {
    return this.dead;
  }

  public requestJump(): boolean {
    if (this.dead || this.paused) {
      return false;
    }
    this.jumpBufferRemainingMs = PLAYER_CONFIG.JUMP_BUFFER_MS;
    return this.tryConsumeJump();
  }

  public clearJumpBuffer(): void {
    this.jumpBufferRemainingMs = 0;
  }

  public setParticlesEnabled(enabled: boolean): void {
    if (this.particlesEnabled === enabled) {
      return;
    }
    this.particlesEnabled = enabled;
    if (!enabled) {
      this.burstEmitter.stop();
      this.switchEmitter.stop();
      this.invincibleEmitter.stop();
    } else {
      this.syncVisualVisibility();
    }
  }

  public setPaused(paused: boolean): void {
    if (this.paused === paused) {
      return;
    }
    this.paused = paused;
    this.jumpBufferRemainingMs = 0;
    this.burstEmitter.setActive(!paused);
    this.switchEmitter.setActive(!paused);
    this.invincibleEmitter.setActive(!paused);
    if (paused) {
      this.activeRingTween?.pause();
      if (this.invincibleEmitter.emitting) {
        this.invincibleEmitter.stop();
      }
    } else {
      this.activeRingTween?.resume();
      this.syncVisualVisibility();
    }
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
    this.bodyVisual.setTint(0xff6b81);
    this.invincibleEmitter.stop();
    this.shieldAura.setVisible(false);
    this.invincibleAura.setVisible(false);
    this.wingLeft.setVisible(false);
    this.wingRight.setVisible(false);
    this.multiplierBadge.setVisible(false);
  }

  public playDeathImpactEffect(): void {
    this.emitBurstTint(0xff5c77, 18);
    this.playPulseRing(0xff5c77, 0.55, 1.8, 220, 0.16);
    this.visualScaleX = 1.18;
    this.visualScaleY = 0.82;
    this.bodyVisual.setScale(this.visualScaleX, this.visualScaleY);
  }

  public reviveAt(x: number, y: number): void {
    this.dead = false;
    this.jumpBufferRemainingMs = 0;
    this.jumpCount = 0;
    this.wasGrounded = true;
    this.maxAirborneVy = 0;
    this.fallingTintActive = false;
    this.fallSparkCooldownMs = 0;
    this.visualScaleX = 1;
    this.visualScaleY = 1;

    this.setPosition(x, y);
    this.setAngle(0);
    this.setAlpha(1);
    this.bodyVisual.clearTint();
    this.bodyVisual.setPosition(x, y);
    this.bodyVisual.setScale(1, 1);
    this.bodyVisual.setAngle(0);
    this.bodyVisual.setAlpha(1);

    const body = this.getArcadeBody();
    body.enable = true;
    body.checkCollision.none = false;
    body.setAllowGravity(true);
    body.moves = true;
    body.setVelocity(0, 0);
    body.updateFromGameObject();

    this.glow.setPosition(x, y);
    this.glow.setAlpha(0.6);
    this.playPulseRing(0xffffff, 0.7, 1.7, 210, 0.14);
    this.syncVisualPositions(0);
    this.syncVisualVisibility();
  }

  public syncBuffVisuals(state: PlayerBuffVisualState): void {
    this.displayedBuff = state.activeBuff;
    this.invincibilityWarnFlicker =
      state.activeBuff === 'INVINCIBILITY' &&
      (state.invincibilityRemainingMs <= 900 || state.invincibilityPendingExpiration);
    this.reviveFlicker = state.reviveProtectionRemainingMs > 0;

    this.syncVisualVisibility();
  }

  public playShieldActivateEffect(): void {
    this.playPulseRing(0x29b6ff, 0.65, 1.45, 200, 0.18);
  }

  public playShieldBreakEffect(): void {
    this.emitBurstTint(0x29b6ff, 20);
    this.playPulseRing(0x80d8ff, 0.9, 1.85, 230, 0.26);
    this.visualScaleX = 1.15;
    this.visualScaleY = 0.86;
  }

  public playHeartPickupEffect(): void {
    this.emitBurstTint(0xff5c8a, 16);
    this.playPulseRing(0xff5c8a, 0.6, 1.55, 220, 0.2);
  }

  public playMultiplierActivateEffect(): void {
    this.playPulseRing(0xffd54f, 0.65, 1.5, 200, 0.18);
  }

  public playMultiplierExpireEffect(): void {
    this.emitBurstTint(0xffd54f, 10);
    this.playPulseRing(0xffd54f, 1.15, 0.65, 200, 0.12);
  }

  public playWingsConsumeEffect(): void {
    this.emitBurstTint(0x64ffda, 14);
    this.playPulseRing(0x64ffda, 0.7, 1.55, 210, 0.16);
  }

  public playPulseRing(
    color: number,
    startScale = 0.7,
    endScale = 1.55,
    durationMs = 210,
    fillAlpha = 0.18
  ): void {
    if (!this.scene?.tweens || !this.fxRing.scene) {
      return;
    }

    this.activeRingTween?.stop();
    this.fxRing.setPosition(this.x, this.y);
    this.fxRing.setFillStyle(color, fillAlpha);
    this.fxRing.setStrokeStyle(2.5, color, 0.95);
    this.fxRing.setScale(startScale);
    this.fxRing.setAlpha(1);
    this.fxRing.setVisible(true);

    this.activeRingTween = this.scene.tweens.add({
      targets: this.fxRing,
      scale: endScale,
      alpha: 0,
      duration: durationMs,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (this.fxRing.scene) {
          this.fxRing.setVisible(false);
        }
        this.activeRingTween = undefined;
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
    const showWings = this.displayedBuff === 'WINGS';

    this.shieldAura.setVisible(showShield);
    this.invincibleAura.setVisible(showInvincible);
    this.multiplierBadge.setVisible(showMultiplier);
    this.wingLeft.setVisible(showWings);
    this.wingRight.setVisible(showWings);

    if (showInvincible) {
      this.glow.setTint(0xffe600);
      if (this.particlesEnabled && !this.paused && !this.invincibleEmitter.emitting) {
        this.invincibleEmitter.start();
      } else if ((!this.particlesEnabled || this.paused) && this.invincibleEmitter.emitting) {
        this.invincibleEmitter.stop();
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
      this.bodyVisual.setAlpha(1);
    }
  }

  public emitBurstTint(tint: number, count = 12): void {
    if (!this.particlesEnabled) {
      return;
    }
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
    this.visualScaleX = 0.84;
    this.visualScaleY = 1.18;
    this.emitFootBurst(8);
    return true;
  }

  public onDimensionSwitch(dimension: Dimension): void {
    this.currentDimension = dimension;
    const accent = DIMENSION_PALETTES[dimension].accent;
    if (this.displayedBuff === null) {
      this.glow.setTint(accent);
    }
    this.visualScaleX = 1.12;
    this.visualScaleY = 0.9;
    if (this.particlesEnabled) {
      this.burstEmitter.setParticleTint(accent);
      this.switchEmitter.setParticleTint(accent);
      this.switchEmitter.emitParticleAt(this.x, this.y, 12);
    }
    this.playPulseRing(accent, 0.65, 1.35, 130, 0.12);
  }

  public update(deltaSeconds: number): void {
    if (this.dead || this.paused) {
      return;
    }

    const body = this.getArcadeBody();
    const grounded = this.isGrounded();

    if (this.jumpBufferRemainingMs > 0) {
      this.jumpBufferRemainingMs = Math.max(0, this.jumpBufferRemainingMs - deltaSeconds * 1000);
    }

    if (!grounded && body.velocity.y > this.maxAirborneVy) {
      this.maxAirborneVy = body.velocity.y;
    }

    if (grounded && body.velocity.y >= 0) {
      if (!this.wasGrounded) {
        const impactStrength = Math.max(0.35, Math.min(1, this.maxAirborneVy / 580));
        this.visualScaleX = 1 + 0.2 * impactStrength;
        this.visualScaleY = 1 - 0.18 * impactStrength;
        this.emitFootBurst(Math.round(5 + 4 * impactStrength));
        this.onLandCallback?.(
          this.maxAirborneVy,
          this.x,
          this.y + PLAYER_CONFIG.HEIGHT / 2
        );
      }
      this.maxAirborneVy = 0;
      this.jumpCount = 0;
      this.setAngle(0);
      this.tryConsumeJump();
    } else if (!grounded) {
      const targetAngle = Phaser.Math.Clamp(body.velocity.y * 0.025, -14, 14);
      this.setAngle(Phaser.Math.Linear(this.angle, targetAngle, Math.min(1, deltaSeconds * 16)));
    }

    // Visual-only falling danger indicator when dropping into an open abyss below ground baseline.
    const isFallingInPit = !grounded && this.y > WORLD_CONFIG.GROUND_Y + 6;
    if (isFallingInPit) {
      if (!this.fallingTintActive) {
        this.fallingTintActive = true;
        this.bodyVisual.setTint(0xff7888);
        this.glow.setTint(0xff5c77);
      }
      this.visualScaleX = 0.88;
      this.visualScaleY = 1.14;
      this.fallSparkCooldownMs -= deltaSeconds * 1000;
      if (this.fallSparkCooldownMs <= 0) {
        this.fallSparkCooldownMs = 85;
        if (this.particlesEnabled) {
          this.burstEmitter.setParticleTint(0xff5c77);
          this.burstEmitter.emitParticleAt(this.x, this.y - PLAYER_CONFIG.HEIGHT / 2, 3);
          this.burstEmitter.setParticleTint(DIMENSION_PALETTES[this.currentDimension].accent);
        }
      }
    } else if (this.fallingTintActive) {
      this.fallingTintActive = false;
      this.fallSparkCooldownMs = 0;
      this.bodyVisual.clearTint();
      this.syncVisualVisibility();
    }

    this.wasGrounded = grounded;

    // Smooth spring return of visual squash & stretch toward (1, 1).
    const recoverFactor = Math.min(1, deltaSeconds * 15);
    this.visualScaleX = Phaser.Math.Linear(this.visualScaleX, 1, recoverFactor);
    this.visualScaleY = Phaser.Math.Linear(this.visualScaleY, 1, recoverFactor);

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
    this.bodyVisual.setPosition(this.x, this.y);
    this.bodyVisual.setScale(this.visualScaleX, this.visualScaleY);
    this.bodyVisual.setAngle(this.angle);

    this.glow.setPosition(this.x, this.y);
    const pulse = 0.5 + 0.08 * Math.sin(now * 0.008);
    this.glow.setAlpha(grounded ? pulse : pulse + 0.12);

    if (this.fxRing.visible) {
      this.fxRing.setPosition(this.x, this.y);
    }

    if (this.displayedBuff === 'INVINCIBILITY') {
      this.invincibleAura.setPosition(this.x, this.y);
      this.invincibleAura.rotation += deltaSeconds * 4.4;
      const flicker = this.invincibilityWarnFlicker
        ? 0.4 + 0.4 * Math.sin(now * 0.03)
        : 0.68 + 0.12 * Math.sin(now * 0.014);
      this.invincibleAura.setAlpha(flicker);
      this.invincibleAura.setScale(1.06 + 0.04 * Math.sin(now * 0.015));
      this.invincibleEmitter.setPosition(this.x - 10, this.y);
      this.bodyVisual.setAlpha(this.invincibilityWarnFlicker ? Math.max(0.65, flicker) : 1);
    } else {
      if (this.reviveFlicker) {
        this.bodyVisual.setAlpha(0.55 + 0.45 * Math.sin(now * 0.035));
      } else {
        this.bodyVisual.setAlpha(1);
      }

      if (this.displayedBuff === 'SHIELD') {
        this.shieldAura.setPosition(this.x, this.y);
        this.shieldAura.setAlpha(0.78 + 0.16 * Math.sin(now * 0.01));
        this.shieldAura.setScale(1 + 0.03 * Math.sin(now * 0.009));
      } else if (this.displayedBuff === 'MULTIPLIER_2X') {
        const floatY = Math.sin(now * 0.008) * 1.5;
        this.multiplierBadge.setPosition(this.x, this.y - 24 + floatY);
        this.multiplierBadge.setAngle(this.angle * 0.4);
      }
    }

    if (this.displayedBuff === 'WINGS') {
      const flap = Math.sin(now * 0.015) * 14;

      this.wingLeft.setPosition(this.x - 13, this.y + 1);
      this.wingRight.setPosition(this.x + 13, this.y + 1);
      this.wingLeft.setScale(1);
      this.wingRight.setScale(1);
      this.wingLeft.setAngle(this.angle - flap);
      this.wingRight.setAngle(this.angle + flap);
    }
  }

  public setMoveSpeed(speed: number): void {
    if (Number.isFinite(speed) && speed > 0) {
      this.moveSpeed = speed;
    }
  }

  public getSpeed(): number {
    return this.moveSpeed;
  }

  public override destroy(fromScene?: boolean): void {
    this.activeRingTween?.stop();
    this.activeRingTween = undefined;
    this.onLandCallback = undefined;
    if (this.fxRing.scene) {
      this.fxRing.destroy();
    }
    this.bodyVisual.destroy();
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
    if (!this.particlesEnabled) {
      return;
    }
    const footY = this.y + PLAYER_CONFIG.HEIGHT / 2;
    this.burstEmitter.emitParticleAt(this.x, footY, count);
  }
}
