import Phaser from 'phaser';
import {
  DIMENSION_CONFIG,
  HAZARD_FORMATIONS,
  SPAWN_CONFIG,
  WORLD_CONFIG,
  type Dimension,
} from '../config/constants';
import type { ObstaclePattern } from '../config/patterns';
import { DimensionHazard } from '../entities/DimensionHazard';
import { DimensionPlatform } from '../entities/DimensionPlatform';
import { PatternGenerator } from './PatternGenerator';

export interface SpawnerDebugInfo {
  currentPatternId: string;
  activePlatforms: number;
  activeHazards: number;
  nextSpawnX: number;
}

export class ObstacleSpawner {
  private readonly scene: Phaser.Scene;
  private readonly generator: PatternGenerator;
  private readonly platformGroup: Phaser.GameObjects.Group;
  private readonly hazardGroup: Phaser.GameObjects.Group;
  private readonly scrollSpeed: number;

  private readonly activePlatforms: DimensionPlatform[] = [];
  private readonly activeHazards: DimensionHazard[] = [];

  private currentDimension: Dimension;
  private nextSpawnX: number = SPAWN_CONFIG.INITIAL_SPAWN_X;
  private currentPatternId = 'none';

  constructor(
    scene: Phaser.Scene,
    generator: PatternGenerator,
    platformGroup: Phaser.GameObjects.Group,
    hazardGroup: Phaser.GameObjects.Group,
    initialDimension: Dimension,
    scrollSpeed: number
  ) {
    this.scene = scene;
    this.generator = generator;
    this.platformGroup = platformGroup;
    this.hazardGroup = hazardGroup;
    this.currentDimension = initialDimension;
    this.scrollSpeed = scrollSpeed;
  }

  public initialize(): void {
    this.spawnUntilAhead();
  }

  public update(deltaSeconds: number): void {
    const deltaX = this.scrollSpeed * deltaSeconds;

    for (const platform of this.activePlatforms) {
      platform.scrollBy(deltaX);
    }

    for (const hazard of this.activeHazards) {
      hazard.scrollBy(deltaX);
    }

    this.nextSpawnX -= deltaX;

    this.cleanupOffscreen();
    this.spawnUntilAhead();
  }

  public setActiveDimension(dimension: Dimension): void {
    this.currentDimension = dimension;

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
      nextSpawnX: Math.round(this.nextSpawnX),
    };
  }

  public destroy(): void {
    this.clearManagedEntities(this.activePlatforms, this.platformGroup);
    this.clearManagedEntities(this.activeHazards, this.hazardGroup);
  }

  private clearManagedEntities<T extends DimensionPlatform | DimensionHazard>(
    entities: T[],
    group: Phaser.GameObjects.Group
  ): void {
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

    this.nextSpawnX = nextOriginX;
    this.currentPatternId = pattern.id;
  }

  private cleanupOffscreen(): void {
    const leftEdge = SPAWN_CONFIG.CLEANUP_LEFT_X;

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
  }
}
