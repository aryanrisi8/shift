import { DIMENSION_CONFIG, type Dimension } from '../config/constants';

export type { Dimension };

export interface DimensionChangeEvent {
  previous: Dimension;
  current: Dimension;
  transitionDurationMs: number;
}

export type DimensionChangeListener = (event: DimensionChangeEvent) => void;

export class DimensionManager {
  private activeDimension: Dimension;
  private switchingEnabled = true;
  private cooldownRemainingMs = 0;
  private transitionRemainingMs = 0;
  private readonly listeners = new Set<DimensionChangeListener>();

  constructor(initialDimension: Dimension = DIMENSION_CONFIG.INITIAL_DIMENSION) {
    this.activeDimension = initialDimension;
  }

  public getActiveDimension(): Dimension {
    return this.activeDimension;
  }

  public canSwitch(): boolean {
    return this.switchingEnabled && this.cooldownRemainingMs <= 0;
  }

  public isTransitioning(): boolean {
    return this.transitionRemainingMs > 0;
  }

  public setSwitchingEnabled(enabled: boolean): void {
    this.switchingEnabled = enabled;
  }

  public subscribe(listener: DimensionChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public requestSwitch(): boolean {
    if (!this.canSwitch()) {
      return false;
    }

    const previous = this.activeDimension;
    const current: Dimension = previous === 'BLUE' ? 'ORANGE' : 'BLUE';

    this.activeDimension = current;
    this.cooldownRemainingMs = DIMENSION_CONFIG.SWITCH_COOLDOWN_MS;
    this.transitionRemainingMs = DIMENSION_CONFIG.TRANSITION_DURATION_MS;

    const event: DimensionChangeEvent = {
      previous,
      current,
      transitionDurationMs: DIMENSION_CONFIG.TRANSITION_DURATION_MS,
    };

    for (const listener of this.listeners) {
      listener(event);
    }

    return true;
  }

  public update(deltaMs: number): void {
    if (this.cooldownRemainingMs > 0) {
      this.cooldownRemainingMs = Math.max(0, this.cooldownRemainingMs - deltaMs);
    }

    if (this.transitionRemainingMs > 0) {
      this.transitionRemainingMs = Math.max(0, this.transitionRemainingMs - deltaMs);
    }
  }

  public destroy(): void {
    this.listeners.clear();
  }
}
