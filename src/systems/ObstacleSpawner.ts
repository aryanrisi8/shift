import Phaser from 'phaser';
import {
  DIMENSION_CONFIG,
  HAZARD_FORMATIONS,
  SPAWN_CONFIG,
  WORLD_CONFIG,
  type CollectibleType,
  type Dimension,
  type HazardDimension,
} from '../config/constants';
import type { GroundGapPlacement, ObstaclePattern } from '../config/patterns';
import { Collectible } from '../entities/Collectible';
import { DimensionHazard } from '../entities/DimensionHazard';
import { DimensionPlatform } from '../entities/DimensionPlatform';
import { GroundSegment } from '../entities/GroundSegment';
import { PatternGenerator } from './PatternGenerator';

export interface SpawnerDebugInfo {
  currentPatternId: string;
  activePlatforms: number;
  activeHazards: number;
  activeGroundSegments: number;
  activeCollectibles: number;
  nextSpawnX: number;
}

export class ObstacleSpawner {
  private readonly scene: Phaser.Scene;
  private readonly generator: PatternGenerator;
  private readonly platformGroup: Phaser.GameObjects.Group;
  private readonly hazardGroup: Phaser.GameObjects.Group;
  private readonly groundGroup?: Phaser.GameObjects.Group;
  private readonly collectibleGroup?: Phaser.GameObjects.Group;
  private readonly scrollSpeed: number;

  private readonly activePlatforms: DimensionPlatform[] = [];
  private readonly activeHazards: DimensionHazard[] = [];
  private readonly activeGroundSegments: GroundSegment[] = [];
  private readonly activeCollectibles: Collectible[] = [];

  private currentDimension: Dimension;
  private nextSpawnX: number = SPAWN_CONFIG.INITIAL_SPAWN_X;
  private worldScrolledX = 0;
  private elapsedMs = 0;
  private currentPatternId = 'none';

  constructor(
    scene: Phaser.Scene,
    generator: PatternGenerator,
    platformGroup: Phaser.GameObjects.Group,
    hazardGroup: Phaser.GameObjects.Group,
    initialDimension: Dimension,
    scrollSpeed: number,
    groundGroup?: Phaser.GameObjects.Group,
    collectibleGroup?: Phaser.GameObjects.Group
  ) {
    this.scene = scene;
    this.generator = generator;
    this.platformGroup = platformGroup;
    this.hazardGroup = hazardGroup;
    this.groundGroup = groundGroup;
    this.collectibleGroup = collectibleGroup;
    this.currentDimension = initialDimension;
    this.scrollSpeed = scrollSpeed;
  }

  public initialize(): void {
    if (this.groundGroup && this.activeGroundSegments.length === 0) {
      const initialLeft = -256;
      this.appendGroundSpan(initialLeft, SPAWN_CONFIG.INITIAL_SPAWN_X);
    }
    this.spawnUntilAhead();
  }

  public update(deltaSeconds: number): void {
    const deltaX = this.scrollSpeed * deltaSeconds;
    this.worldScrolledX += deltaX;
    this.elapsedMs += deltaSeconds * 1000;

    for (const segment of this.activeGroundSegments) {
      segment.scrollBy(deltaX);
    }

    for (const platform of this.activePlatforms) {
      platform.scrollBy(deltaX);
    }

    for (const hazard of this.activeHazards) {
      hazard.scrollBy(deltaX);
    }

    for (const collectible of this.activeCollectibles) {
      collectible.scrollBy(deltaX, this.elapsedMs);
    }

    this.nextSpawnX -= deltaX;

    this.cleanupOffscreen();
    this.spawnUntilAhead();
  }

  public setActiveDimension(dimension: Dimension): void {
    this.currentDimension = dimension;

    for (const segment of this.activeGroundSegments) {
      segment.setActiveDimension(dimension);
    }

    for (const platform of this.activePlatforms) {
      platform.setActiveDimension(dimension);
    }

    for (const hazard of this.activeHazards) {
      hazard.setActiveDimension(dimension);
    }
  }

  public getDebugInfo(): SpawnerDebugInfo {
    return {
      currentPatternId: this.currentPatternId,
      activePlatforms: this.activePlatforms.length,
      activeHazards: this.activeHazards.length,
      activeGroundSegments: this.activeGroundSegments.length,
      activeCollectibles: this.activeCollectibles.length,
      nextSpawnX: Math.round(this.nextSpawnX),
    };
  }

  public ensureSafeSurfaceForRevival(
    playerCenterX: number,
    playerHalfW: number,
    playerHalfH: number
  ): number {
    const safeY = WORLD_CONFIG.GROUND_Y - playerHalfH;

    if (!this.groundGroup) {
      return safeY;
    }

    const leftNeed = playerCenterX - playerHalfW;
    const rightNeed = playerCenterX + playerHalfW + 24;
    const hasSupport = this.activeGroundSegments.some(
      (seg) => seg.x <= leftNeed && seg.getRightX() >= rightNeed
    );

    if (hasSupport) {
      return safeY;
    }

    // Find next solid ground edge ahead of player so a one-way bridge covers only the gap.
    let nextSolidLeft = Infinity;
    for (const seg of this.activeGroundSegments) {
      if (!seg.isOneWayBridge() && seg.getRightX() > leftNeed && seg.x > leftNeed) {
        if (seg.x < nextSolidLeft) {
          nextSolidLeft = seg.x;
        }
      }
    }

    const bridgeLeft = playerCenterX - 64;
    const targetRight =
      Number.isFinite(nextSolidLeft)
        ? Math.min(nextSolidLeft + 24, bridgeLeft + 480)
        : playerCenterX + 200;
    const bridgeWidth = Math.max(160, targetRight - bridgeLeft);

    const bridge = new GroundSegment(
      this.scene,
      bridgeLeft,
      bridgeWidth,
      bridgeLeft + this.worldScrolledX,
      this.currentDimension,
      true
    );
    this.groundGroup.add(bridge);
    this.activeGroundSegments.push(bridge);

    return safeY;
  }

  public hasSafeWingsLandingGround(playerCenterX: number, playerHalfW: number): boolean {
    if (!this.groundGroup) {
      return true;
    }

    const needLeft = playerCenterX - playerHalfW;
    const needRight = playerCenterX + playerHalfW + 64;
    return this.activeGroundSegments.some(
      (seg) => seg.x <= needLeft && seg.getRightX() >= needRight
    );
  }

  public spawnTestCollectible(
    type: CollectibleType,
    x: number,
    y: number
  ): Collectible | null {
    if (!this.collectibleGroup) {
      return null;
    }

    const collectible = new Collectible(this.scene, x, y, type, 0);
    this.collectibleGroup.add(collectible);
    this.activeCollectibles.push(collectible);
    return collectible;
  }

  public spawnTestHazard(dimension: HazardDimension, x: number): DimensionHazard {
    const hazardWidth = HAZARD_FORMATIONS.SINGLE;
    const centerY = WORLD_CONFIG.GROUND_Y - DIMENSION_CONFIG.HAZARD_HEIGHT / 2;
    const hazard = new DimensionHazard(this.scene, x, centerY, hazardWidth, dimension);
    hazard.setActiveDimension(this.currentDimension);
    this.hazardGroup.add(hazard);
    this.activeHazards.push(hazard);
    return hazard;
  }

  public carveTestGap(gapStartX: number, gapWidth = 128): void {
    if (!this.groundGroup || gapWidth <= 0) {
      return;
    }

    const gapEndX = gapStartX + gapWidth;
    const snapshot = [...this.activeGroundSegments];

    for (const seg of snapshot) {
      if (seg.isOneWayBridge()) {
        continue;
      }

      const segLeft = seg.x;
      const segRight = seg.getRightX();
      if (segLeft >= gapEndX || segRight <= gapStartX) {
        continue;
      }

      const idx = this.activeGroundSegments.indexOf(seg);
      if (idx !== -1) {
        this.activeGroundSegments.splice(idx, 1);
      }
      this.groundGroup.remove(seg, true, true);

      if (segLeft < gapStartX - 16) {
        const leftPiece = new GroundSegment(
          this.scene,
          segLeft,
          gapStartX - segLeft,
          segLeft + this.worldScrolledX,
          this.currentDimension
        );
        this.groundGroup.add(leftPiece);
        this.activeGroundSegments.push(leftPiece);
      }

      if (segRight > gapEndX + 16) {
        const rightPiece = new GroundSegment(
          this.scene,
          gapEndX,
          segRight - gapEndX,
          gapEndX + this.worldScrolledX,
          this.currentDimension
        );
        this.groundGroup.add(rightPiece);
        this.activeGroundSegments.push(rightPiece);
      }
    }

    this.activeGroundSegments.sort((a, b) => a.x - b.x);
  }

  public destroy(): void {
    if (this.groundGroup) {
      this.clearManagedEntities(this.activeGroundSegments, this.groundGroup);
    }
    if (this.collectibleGroup) {
      this.clearManagedEntities(this.activeCollectibles, this.collectibleGroup);
    }
    this.clearManagedEntities(this.activePlatforms, this.platformGroup);
    this.clearManagedEntities(this.activeHazards, this.hazardGroup);
  }

  private clearManagedEntities<
    T extends DimensionPlatform | DimensionHazard | GroundSegment | Collectible,
  >(entities: T[], group: Phaser.GameObjects.Group): void {
    // During scene shutdown/restart, Phaser's UpdateList may destroy scene Groups
    // (clearing group.children to undefined) before custom SHUTDOWN listeners run.
    const isGroupIntact = Boolean(group.scene && group.children);

    for (const entity of entities) {
      if (isGroupIntact) {
        group.remove(entity, true, true);
      } else if (entity.scene) {
        entity.destroy();
      }
    }

    entities.length = 0;
  }

  private spawnUntilAhead(): void {
    while (this.nextSpawnX < SPAWN_CONFIG.SPAWN_AHEAD_X) {
      const pattern = this.generator.nextPattern();
      this.spawnPattern(pattern);
    }
  }

  private spawnPattern(pattern: ObstaclePattern): void {
    const originX = this.nextSpawnX;
    const nextOriginX = originX + pattern.width + SPAWN_CONFIG.MIN_PATTERN_GAP_PX;
    const platformHalfH = DIMENSION_CONFIG.PLATFORM_HEIGHT / 2;
    const hazardHalfH = DIMENSION_CONFIG.HAZARD_HEIGHT / 2;

    if (this.groundGroup) {
      this.spawnGroundSpansForPattern(originX, nextOriginX, pattern.gaps);
    }

    const spawnedPlatforms: DimensionPlatform[] = [];

    for (const spec of pattern.platforms) {
      const centerX = originX + spec.offsetX + spec.width / 2;
      const centerY = WORLD_CONFIG.GROUND_Y - spec.topOffsetFromGround + platformHalfH;

      const platform = new DimensionPlatform(
        this.scene,
        centerX,
        centerY,
        spec.width,
        spec.dimension
      );
      platform.setActiveDimension(this.currentDimension);
      this.platformGroup.add(platform);
      this.activePlatforms.push(platform);
      spawnedPlatforms.push(platform);
    }

    for (const spec of pattern.hazards) {
      const hazardWidth = HAZARD_FORMATIONS[spec.formation ?? 'SINGLE'];
      const hazardHalfW = hazardWidth / 2;

      let centerX: number;
      let centerY: number;

      if (spec.platformIndex !== undefined) {
        const hostPlatform = spawnedPlatforms[spec.platformIndex];
        const hostSpec = pattern.platforms[spec.platformIndex];
        if (!hostPlatform || !hostSpec) {
          continue;
        }
        centerX = originX + hostSpec.offsetX + spec.offsetX + hazardHalfW;
        centerY = WORLD_CONFIG.GROUND_Y - hostSpec.topOffsetFromGround - hazardHalfH;
      } else {
        centerX = originX + spec.offsetX + hazardHalfW;
        centerY = WORLD_CONFIG.GROUND_Y - spec.bottomOffsetFromGround - hazardHalfH;
      }

      const hazard = new DimensionHazard(
        this.scene,
        centerX,
        centerY,
        hazardWidth,
        spec.dimension
      );
      hazard.setActiveDimension(this.currentDimension);
      this.hazardGroup.add(hazard);
      this.activeHazards.push(hazard);
    }

    if (this.collectibleGroup && pattern.collectibles) {
      for (const spec of pattern.collectibles) {
        if (spec.spawnChance !== undefined && spec.spawnChance < 1 && Math.random() >= spec.spawnChance) {
          continue;
        }

        let centerX: number;
        let centerY: number;

        if (spec.platformIndex !== undefined) {
          const hostSpec = pattern.platforms[spec.platformIndex];
          if (!hostSpec) {
            continue;
          }
          centerX = originX + hostSpec.offsetX + spec.offsetX;
          centerY = WORLD_CONFIG.GROUND_Y - hostSpec.topOffsetFromGround - spec.heightAboveSurface;
        } else {
          centerX = originX + spec.offsetX;
          centerY = WORLD_CONFIG.GROUND_Y - spec.heightAboveSurface;
        }

        const collectible = new Collectible(
          this.scene,
          centerX,
          centerY,
          spec.type,
          (centerX * 0.02) % (Math.PI * 2)
        );
        this.collectibleGroup.add(collectible);
        this.activeCollectibles.push(collectible);
      }
    }

    this.nextSpawnX = nextOriginX;
    this.currentPatternId = pattern.id;
  }

  private spawnGroundSpansForPattern(
    originX: number,
    nextOriginX: number,
    gaps?: readonly GroundGapPlacement[]
  ): void {
    if (!gaps || gaps.length === 0) {
      this.appendGroundSpan(originX, nextOriginX);
      return;
    }

    const sortedGaps = [...gaps].sort((a, b) => a.offsetX - b.offsetX);
    let cursorX = originX;

    for (const gap of sortedGaps) {
      const gapStart = originX + gap.offsetX;
      const gapEnd = gapStart + gap.width;

      if (gapStart > cursorX) {
        this.appendGroundSpan(cursorX, gapStart);
      }
      cursorX = Math.max(cursorX, gapEnd);
    }

    if (nextOriginX > cursorX) {
      this.appendGroundSpan(cursorX, nextOriginX);
    }
  }

  private appendGroundSpan(startX: number, endX: number): void {
    if (!this.groundGroup) {
      return;
    }

    const spanWidth = endX - startX;
    if (spanWidth <= 0) {
      return;
    }

    const last = this.activeGroundSegments[this.activeGroundSegments.length - 1];
    if (last && !last.isOneWayBridge() && Math.abs(last.getRightX() - startX) <= 1.5) {
      last.extendWidth(endX - last.x);
      return;
    }

    const segment = new GroundSegment(
      this.scene,
      startX,
      spanWidth,
      startX + this.worldScrolledX,
      this.currentDimension
    );
    this.groundGroup.add(segment);
    this.activeGroundSegments.push(segment);
  }

  private cleanupOffscreen(): void {
    const leftEdge = SPAWN_CONFIG.CLEANUP_LEFT_X;

    if (this.groundGroup) {
      for (let i = this.activeGroundSegments.length - 1; i >= 0; i--) {
        const segment = this.activeGroundSegments[i];
        if (!segment) {
          continue;
        }

        if (!segment.isOneWayBridge() && segment.x < -384 && segment.getRightX() > -128) {
          segment.trimLeft(-segment.x - 192);
        }

        if (segment.getRightX() < leftEdge) {
          this.groundGroup.remove(segment, true, true);
          this.activeGroundSegments.splice(i, 1);
        }
      }
    }

    for (let i = this.activePlatforms.length - 1; i >= 0; i--) {
      const platform = this.activePlatforms[i];
      if (!platform) {
        continue;
      }

      if (platform.x + platform.width / 2 < leftEdge) {
        this.platformGroup.remove(platform, true, true);
        this.activePlatforms.splice(i, 1);
      }
    }

    for (let i = this.activeHazards.length - 1; i >= 0; i--) {
      const hazard = this.activeHazards[i];
      if (!hazard) {
        continue;
      }

      if (hazard.x + hazard.width / 2 < leftEdge) {
        this.hazardGroup.remove(hazard, true, true);
        this.activeHazards.splice(i, 1);
      }
    }

    if (this.collectibleGroup) {
      for (let i = this.activeCollectibles.length - 1; i >= 0; i--) {
        const collectible = this.activeCollectibles[i];
        if (!collectible) {
          continue;
        }

        if (collectible.isCollected() || collectible.x + collectible.width / 2 < leftEdge) {
          this.collectibleGroup.remove(collectible, true, true);
          this.activeCollectibles.splice(i, 1);
        }
      }
    }
  }
}
