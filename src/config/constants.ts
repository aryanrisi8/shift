export type Dimension = 'BLUE' | 'ORANGE';
export type HazardDimension = Dimension | 'SHARED';
export type ActiveBuffType =
  | 'SHIELD'
  | 'INVINCIBILITY'
  | 'MULTIPLIER_2X'
  | 'WINGS';
export type CollectibleType = 'HEART' | ActiveBuffType | 'MYSTERY';
export type DifficultyPhase = 'LEARNING' | 'BUILDING' | 'CHALLENGING' | 'MASTERY';

export const GAME_CONFIG = {
  WIDTH: 960,
  HEIGHT: 540,
  TITLE: 'SHIFT',
} as const;

export const PHYSICS_CONFIG = {
  GRAVITY_Y: 1500,
} as const;

export const PLAYER_CONFIG = {
  WIDTH: 32,
  HEIGHT: 32,
  START_X: 220,
  JUMP_VELOCITY: -570,
  HORIZONTAL_SPEED: 340,
  MAX_JUMPS: 1,
  JUMP_BUFFER_MS: 100,
} as const;

export const WORLD_CONFIG = {
  GROUND_HEIGHT: 96,
  GROUND_Y: GAME_CONFIG.HEIGHT - 96,
  GROUND_TILE_WIDTH: 64,
  FALL_DEATH_Y: GAME_CONFIG.HEIGHT + 24,
  SCROLL_SPEED: PLAYER_CONFIG.HORIZONTAL_SPEED,
  PARALLAX_FAR_SPEED_FACTOR: 0.15,
  PARALLAX_MID_SPEED_FACTOR: 0.4,
} as const;

export const SPAWN_CONFIG = {
  INITIAL_SPAWN_X: GAME_CONFIG.WIDTH + 100,
  SPAWN_AHEAD_X: GAME_CONFIG.WIDTH + 520,
  MIN_PATTERN_GAP_PX: 240,
  CLEANUP_LEFT_X: -180,
  BREATHING_INTERVAL_MIN: 5,
  BREATHING_INTERVAL_MAX: 11,
} as const;

export const PLATFORM_WIDTHS = {
  SHORT: 96,
  MEDIUM: 192,
  LONG: 384,
} as const;

export const PLATFORM_ELEVATIONS = {
  LOW: 60,
  MID: 96,
  HIGH: 136,
  SKY: 180,
  APEX: 224,
} as const;

export const HAZARD_FORMATIONS = {
  SINGLE: 36,
  SHORT_STRIP: 72,
  MEDIUM_STRIP: 144,
  LONG_STRIP: 252,
} as const;

export const SCORE_CONFIG = {
  PIXELS_PER_METRE: 100,
  RESTART_INPUT_DELAY_MS: 200,
  REVIVE_INPUT_DELAY_MS: 280,
} as const;

export const DIFFICULTY_CONFIG = {
  BASE_SCROLL_SPEED: PLAYER_CONFIG.HORIZONTAL_SPEED,
  MAX_SCROLL_SPEED: 440,
  SPEED_QUANTIZE_STEP: 10,
  MIN_PATTERN_GAP_TIME_SEC: SPAWN_CONFIG.MIN_PATTERN_GAP_PX / PLAYER_CONFIG.HORIZONTAL_SPEED,
  PHASE_THRESHOLDS_METRES: {
    LEARNING: 0,
    BUILDING: 500,
    CHALLENGING: 1500,
    MASTERY: 3000,
  },
  SPEED_CURVE_POINTS: [
    { distanceMetres: 0, speed: 340 },
    { distanceMetres: 500, speed: 360 },
    { distanceMetres: 1500, speed: 390 },
    { distanceMetres: 3000, speed: 420 },
    { distanceMetres: 4500, speed: 440 },
  ],
} as const;

export const STORAGE_KEYS = {
  BEST_DISTANCE: 'shift_best_distance',
  HEARTS: 'shift_hearts',
  SETTINGS: 'shift_settings',
} as const;

export const HEART_CONFIG = {
  MAX_HEARTS: 3,
  INITIAL_HEARTS: 0,
} as const;

export const BUFF_CONFIG = {
  INVINCIBILITY_DURATION_MS: 6000,
  REVIVE_INVINCIBILITY_DURATION_MS: 3000,
  MULTIPLIER_2X_DURATION_MS: 12000,
  SAFE_EXPIRATION_LOOKAHEAD_SEC: 1.5,
  MYSTERY_WEIGHTS: {
    SHIELD: 0.6,
    MULTIPLIER_2X: 0.35,
    INVINCIBILITY: 0.05,
  },
} as const;

export const COLLECTIBLE_CONFIG = {
  SIZE: 30,
  HITBOX_SIZE: 26,
  HOVER_AMPLITUDE_PX: 4,
  HOVER_SPEED_RAD: 0.005,
  MIN_PATTERNS_BETWEEN_REWARDS: 3,
  MIN_PATTERNS_BETWEEN_HEARTS: 10,
  MIN_PATTERNS_BETWEEN_WINGS: 10,
  SAFE_REACTION_WINDOW_SEC: 1.55,
  MYSTERY_REACTION_WINDOW_SEC: 1.75,
} as const;

export const DIMENSION_CONFIG = {
  INITIAL_DIMENSION: 'BLUE' as Dimension,
  SWITCH_COOLDOWN_MS: 100,
  TRANSITION_DURATION_MS: 80,
  PLATFORM_HEIGHT: 20,
  PLATFORM_TILE_WIDTH: 32,
  HAZARD_WIDTH: 36,
  HAZARD_HEIGHT: 28,
  HAZARD_HITBOX_INSET_X: 8,
  HAZARD_HITBOX_WIDTH: 20,
  HAZARD_HITBOX_HEIGHT: 18,
  HAZARD_HIT_FEEDBACK_MS: 950,
  HAZARD_LOG_COOLDOWN_MS: 350,
} as const;

export interface DimensionPalette {
  backgroundHex: string;
  background: number;
  horizon: number;
  grid: number;
  pillar: number;
  pillarAccent: number;
  groundFill: number;
  groundSubgrid: number;
  groundEdge: number;
  groundGlow: number;
  platformFill: number;
  platformEdge: number;
  platformInner: number;
  hazardFill: number;
  hazardEdge: number;
  hazardCore: number;
  accent: number;
  accentHex: string;
  transitionTint: number;
}

export const DIMENSION_PALETTES: Record<Dimension, DimensionPalette> = {
  BLUE: {
    backgroundHex: '#070b18',
    background: 0x070b18,
    horizon: 0x0d1730,
    grid: 0x102244,
    pillar: 0x0b1833,
    pillarAccent: 0x11365e,
    groundFill: 0x0a1326,
    groundSubgrid: 0x122645,
    groundEdge: 0x00e5ff,
    groundGlow: 0x00aacc,
    platformFill: 0x0d2140,
    platformEdge: 0x00f0ff,
    platformInner: 0x38f6ff,
    hazardFill: 0x092442,
    hazardEdge: 0x00f0ff,
    hazardCore: 0xb8fbff,
    accent: 0x00f0ff,
    accentHex: '#00f0ff',
    transitionTint: 0x00b8ff,
  },
  ORANGE: {
    backgroundHex: '#160b07',
    background: 0x160b07,
    horizon: 0x2b150b,
    grid: 0x3d1d10,
    pillar: 0x231109,
    pillarAccent: 0x6b2f12,
    groundFill: 0x1d0e08,
    groundSubgrid: 0x3b1c0e,
    groundEdge: 0xff8c1a,
    groundGlow: 0xd96200,
    platformFill: 0x361909,
    platformEdge: 0xff9d2e,
    platformInner: 0xffc266,
    hazardFill: 0x3b1707,
    hazardEdge: 0xff8c1a,
    hazardCore: 0xffe0b2,
    accent: 0xff9d2e,
    accentHex: '#ff9d2e',
    transitionTint: 0xff7b00,
  },
} as const;

export const COLORS = {
  BACKGROUND_HEX: DIMENSION_PALETTES.BLUE.backgroundHex,
  BACKGROUND: DIMENSION_PALETTES.BLUE.background,
  BACKGROUND_HORIZON: DIMENSION_PALETTES.BLUE.horizon,
  GRID_FAR: DIMENSION_PALETTES.BLUE.grid,
  PILLAR_MID: DIMENSION_PALETTES.BLUE.pillar,
  PILLAR_ACCENT: DIMENSION_PALETTES.BLUE.pillarAccent,
  GROUND_FILL: DIMENSION_PALETTES.BLUE.groundFill,
  GROUND_SUBGRID: DIMENSION_PALETTES.BLUE.groundSubgrid,
  GROUND_EDGE: DIMENSION_PALETTES.BLUE.groundEdge,
  GROUND_GLOW: DIMENSION_PALETTES.BLUE.groundGlow,
  PLAYER_FILL: 0x0b1b36,
  PLAYER_BORDER: 0x00f0ff,
  PLAYER_CORE: 0x38f6ff,
  PLAYER_HIGHLIGHT: 0xe6ffff,
  HUD_TEXT: '#7beeff',
  HUD_MUTED: '#6f8ea8',
} as const;

export const TEXTURE_KEYS = {
  PLAYER: 'shift-player',
  PLAYER_GLOW: 'shift-player-glow',
  GROUND_TILE: 'shift-ground-tile',
  GROUND_TILE_ORANGE: 'shift-ground-tile-orange',
  BG_FAR_GRID: 'shift-bg-far-grid',
  BG_FAR_GRID_ORANGE: 'shift-bg-far-grid-orange',
  BG_MID_SILHOUETTE: 'shift-bg-mid-silhouette',
  BG_MID_SILHOUETTE_ORANGE: 'shift-bg-mid-silhouette-orange',
  PLATFORM_BLUE_ACTIVE: 'shift-platform-blue-active',
  PLATFORM_BLUE_INACTIVE: 'shift-platform-blue-inactive',
  PLATFORM_ORANGE_ACTIVE: 'shift-platform-orange-active',
  PLATFORM_ORANGE_INACTIVE: 'shift-platform-orange-inactive',
  HAZARD_BLUE: 'shift-hazard-blue',
  HAZARD_ORANGE: 'shift-hazard-orange',
  HAZARD_SHARED: 'shift-hazard-shared',
  COLLECTIBLE_HEART: 'shift-collectible-heart',
  COLLECTIBLE_SHIELD: 'shift-collectible-shield',
  COLLECTIBLE_INVINCIBILITY: 'shift-collectible-invincibility',
  COLLECTIBLE_2X: 'shift-collectible-2x',
  COLLECTIBLE_WINGS: 'shift-collectible-wings',
  COLLECTIBLE_MYSTERY: 'shift-collectible-mystery',
  PLAYER_SHIELD_AURA: 'shift-player-shield-aura',
  PLAYER_INVINCIBLE_AURA: 'shift-player-invincible-aura',
  PLAYER_WING_LEFT: 'shift-player-wing-left',
  PLAYER_WING_RIGHT: 'shift-player-wing-right',
  PARTICLE: 'shift-particle',
} as const;

export const SCENE_KEYS = {
  BOOT: 'BootScene',
  MENU: 'MenuScene',
  GAME: 'GameScene',
} as const;
