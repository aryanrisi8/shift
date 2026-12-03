import {
  GAME_CONFIG,
  HEART_CONFIG,
  WORLD_CONFIG,
  type ActiveBuffType,
  type CollectibleType,
  type DifficultyPhase,
  type Dimension,
  type HazardDimension,
} from '../config/constants';
import type { Player } from '../entities/Player';
import type { AppliedBuffOutcome, BuffManager, MysteryRewardType } from '../systems/BuffManager';
import type { DifficultyManager } from '../systems/DifficultyManager';
import type { HeartInventory } from '../systems/HeartInventory';
import type { ObstacleSpawner } from '../systems/ObstacleSpawner';
import type { ScoreManager } from '../systems/ScoreManager';

export interface TestingHost {
  getRunState(): string;
  getDimension(): Dimension;
  player: Player;
  obstacleSpawner: ObstacleSpawner;
  scoreManager: ScoreManager;
  difficultyManager: DifficultyManager;
  buffManager: BuffManager;
  heartInventory: HeartInventory;
  applyBuffOutcome(outcome: AppliedBuffOutcome): void;
  triggerFatal(): void;
  reviveRun(): void;
  endRunFromPrompt(): void;
  syncHud(): void;
  getPerfStats?(): {
    updateDurationMs: number;
    maxUpdateDurationMs: number;
  };
}

export interface TestingSnapshot {
  runState: string;
  dimension: string;
  hearts: number;
  maxHearts: number;
  activeBuff: ActiveBuffType | null;
  invincibilityMs: number;
  invincibilityPending: boolean;
  multiplier2xMs: number;
  reviveProtectionMs: number;
  wingsCrossingGap: boolean;
  gapProtectionActive: boolean;
  actualDistanceMetres: number;
  distanceMetres: number;
  scrollSpeed: number;
  difficultyPhase: DifficultyPhase;
  difficultyMultiplier: number;
  categoryWeightsLabel: string;
  intensityWeightsLabel: string;
  currentPatternIntensity: string;
  isRecoveryPattern: boolean;
  patternsSinceRecovery: number;
  nextRecoveryThreshold: number;
  updateDurationMs: number;
  maxUpdateDurationMs: number;
  patternSelectMs: number;
  spawnDurationMs: number;
  routeEvalMs: number;
  routeEvaluations: number;
  cacheHits: number;
  cacheMisses: number;
}

export interface TestingBridge {
  getSnapshot(): TestingSnapshot;
  spawnCollectible(type: CollectibleType): void;
  activateBuff(type: ActiveBuffType): void;
  clearBuff(): void;
  cycleNextBuff(): void;
  expireTimedBuffs(): void;
  refreshTimedBuffs(): void;
  fastForwardTimedTo500Ms(): void;
  forceMystery(outcome: MysteryRewardType): void;
  triggerRandomMystery(): void;
  triggerWingsRescue(): void;
  spawnGapWithNearbySpike(): void;
  spawnInvincibilityGap(): void;
  spawnInvincibilityMultiGap(): void;
  triggerInvincibilityPendingGap(): void;
  triggerInvincibilityPendingSequence(): void;
  addHeart(): void;
  removeHeart(): void;
  setHearts(count: 0 | 1 | 2 | 3): void;
  resetTestData(): void;
  simulateHazardDeath(): void;
  simulateGapDeath(): void;
  openRevivalPrompt(): void;
  triggerRevive(): void;
  triggerEndRun(): void;
  spawnHazard(dimension: HazardDimension): void;
  spawnGroundGap(): void;
  setDistanceMetres(metres: number): void;
  adjustDistanceMetres(deltaMetres: number): void;
  resetDifficultyProgression(): void;
  getNotice(): string;
}

const BUFF_CYCLE_ORDER: readonly ActiveBuffType[] = [
  'SHIELD',
  'INVINCIBILITY',
  'MULTIPLIER_2X',
  'WINGS',
];

export function mountTestingMode(host: TestingHost): TestingModeController {
  let notice = '';

  const bridge: TestingBridge = {
    getSnapshot: () => {
      const diff = host.difficultyManager.getDebugSnapshot();
      const diffPerf = host.difficultyManager.getPerfMetrics();
      const spawnerInfo = host.obstacleSpawner.getDebugInfo();
      const framePerf = host.getPerfStats?.() ?? {
        updateDurationMs: 0,
        maxUpdateDurationMs: 0,
      };
      const cw = diff.weights.categoryWeights;
      const iw = diff.weights.intensityWeights;
      return {
        runState: host.getRunState(),
        dimension: host.getDimension(),
        hearts: host.heartInventory.getCount(),
        maxHearts: HEART_CONFIG.MAX_HEARTS,
        activeBuff: host.buffManager.getActiveBuff(),
        invincibilityMs: host.buffManager.getInvincibilityRemainingMs(),
        invincibilityPending: host.buffManager.isInvincibilityPendingExpiration(),
        multiplier2xMs: host.buffManager.getMultiplier2xRemainingMs(),
        reviveProtectionMs: host.buffManager.getReviveProtectionRemainingMs(),
        wingsCrossingGap: host.buffManager.isWingsCrossingGap(),
        gapProtectionActive: host.buffManager.isGapProtectionActive(),
        actualDistanceMetres: host.scoreManager.getActualWorldDistanceMetres(),
        distanceMetres: host.scoreManager.getDistanceMetres(),
        scrollSpeed: Number(host.player.getSpeed().toFixed(1)),
        difficultyPhase: diff.phase,
        difficultyMultiplier: diff.difficultyMultiplier,
        categoryWeightsLabel: `J:${cw.JUMP.toFixed(2)} S:${cw.SWITCH.toFixed(2)} C:${cw.COMBINATION.toFixed(2)}`,
        intensityWeightsLabel: `L:${iw.LOW.toFixed(2)} M:${iw.MEDIUM.toFixed(2)} H:${iw.HIGH.toFixed(2)}`,
        currentPatternIntensity: spawnerInfo.currentPatternIntensity ?? '-',
        isRecoveryPattern: spawnerInfo.isRecoveryPattern,
        patternsSinceRecovery: spawnerInfo.patternsSinceRecovery,
        nextRecoveryThreshold: spawnerInfo.nextRecoveryThreshold,
        updateDurationMs: framePerf.updateDurationMs,
        maxUpdateDurationMs: framePerf.maxUpdateDurationMs,
        patternSelectMs: spawnerInfo.lastPatternSelectMs,
        spawnDurationMs: spawnerInfo.lastSpawnDurationMs,
        routeEvalMs: diffPerf.totalRouteEvalMs,
        routeEvaluations: diffPerf.routeEvaluations,
        cacheHits: diffPerf.cacheHits,
        cacheMisses: diffPerf.cacheMisses,
      };
    },
    spawnCollectible: (type) => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Resume PLAYING state to collect spawns';
        return;
      }
      const spawnX = Math.min(GAME_CONFIG.WIDTH - 40, host.player.x + 150);
      const spawnY = WORLD_CONFIG.GROUND_Y - 28;
      host.obstacleSpawner.spawnTestCollectible(type, spawnX, spawnY);
      notice = `Spawned ${type} ahead on ground`;
    },
    activateBuff: (type) => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      const outcome = host.buffManager.forceActivateBuff(type);
      host.applyBuffOutcome(outcome);
      notice = outcome.replacedBuff
        ? `Replaced ${outcome.replacedBuff} -> ${outcome.resolvedType}`
        : `Activated ${outcome.resolvedType}`;
    },
    clearBuff: () => {
      host.buffManager.reset();
      host.syncHud();
      notice = 'Cleared active buff slot';
    },
    cycleNextBuff: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      const current = host.buffManager.getActiveBuff();
      const idx = current ? BUFF_CYCLE_ORDER.indexOf(current) : -1;
      const next = BUFF_CYCLE_ORDER[(idx + 1) % BUFF_CYCLE_ORDER.length]!;
      const outcome = host.buffManager.forceActivateBuff(next);
      host.applyBuffOutcome(outcome);
      notice = outcome.replacedBuff
        ? `Replaced ${outcome.replacedBuff} -> ${next}`
        : `Activated ${next}`;
    },
    expireTimedBuffs: () => {
      host.buffManager.expireTimedBuffs();
      host.syncHud();
      notice = 'Force-expired timed buffs (Shield/Wings kept)';
    },
    refreshTimedBuffs: () => {
      const res = host.buffManager.refreshTimedBuffs();
      host.syncHud();
      notice =
        res.refreshedInvincibility || res.refreshedMultiplier2x
          ? 'Refreshed active timed buff'
          : 'No timed buff active to refresh';
    },
    fastForwardTimedTo500Ms: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      if (!host.buffManager.fastForwardActiveTimedToMs(500)) {
        host.applyBuffOutcome(host.buffManager.forceActivateBuff('INVINCIBILITY'));
        host.buffManager.fastForwardActiveTimedToMs(500);
      }
      host.syncHud();
      notice = 'Set active timed buff to 0.5s remaining';
    },
    forceMystery: (outcome) => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      const res = host.buffManager.applyForcedMystery(outcome);
      host.applyBuffOutcome(res);
      notice = res.replacedBuff
        ? `Mystery replaced ${res.replacedBuff} -> ${res.resolvedType}`
        : `Forced MYSTERY -> ${res.resolvedType}`;
    },
    triggerRandomMystery: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      const res = host.buffManager.applyCollectible('MYSTERY');
      host.applyBuffOutcome(res);
      notice = res.replacedBuff
        ? `Mystery replaced ${res.replacedBuff} -> ${res.resolvedType}`
        : `Random MYSTERY rolled ${res.resolvedType}`;
    },
    triggerWingsRescue: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      if (!host.buffManager.hasWings()) {
        host.applyBuffOutcome(host.buffManager.forceActivateBuff('WINGS'));
      }
      const gapStart = Math.min(GAME_CONFIG.WIDTH - 220, host.player.x + 80);
      host.obstacleSpawner.carveTestGap(gapStart, 150);
      notice = 'Equipped WINGS + 150px gap ahead (ground-level crossing)';
    },
    spawnGapWithNearbySpike: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      const gapStart = Math.min(GAME_CONFIG.WIDTH - 340, host.player.x + 190);
      host.obstacleSpawner.carveTestGap(gapStart, 128);
      host.obstacleSpawner.spawnTestHazard('SHARED', gapStart + 280);
      notice = 'Spawned 128px gap + nearby SHARED spike';
    },
    spawnInvincibilityGap: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      if (!host.buffManager.isInvincible()) {
        host.applyBuffOutcome(host.buffManager.forceActivateBuff('INVINCIBILITY'));
      }
      const gapStart = Math.min(GAME_CONFIG.WIDTH - 220, host.player.x + 150);
      host.obstacleSpawner.carveTestGap(gapStart, 148);
      notice = 'Invincibility active + 148px ground gap ahead';
    },
    spawnInvincibilityMultiGap: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      host.applyBuffOutcome(host.buffManager.forceActivateBuff('INVINCIBILITY'));
      const firstGap = Math.min(GAME_CONFIG.WIDTH - 460, host.player.x + 140);
      host.obstacleSpawner.carveTestGap(firstGap, 130);
      host.obstacleSpawner.carveTestGap(firstGap + 270, 130);
      notice = 'Invincibility + 2 consecutive gaps ahead';
    },
    triggerInvincibilityPendingGap: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      host.applyBuffOutcome(host.buffManager.forceActivateBuff('INVINCIBILITY'));
      host.buffManager.fastForwardActiveTimedToMs(650);
      const gapStart = Math.min(GAME_CONFIG.WIDTH - 220, host.player.x + 185);
      host.obstacleSpawner.carveTestGap(gapStart, 145);
      host.syncHud();
      notice = 'Invincibility (0.65s) expires mid-gap -> holds SAFE EXIT';
    },
    triggerInvincibilityPendingSequence: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      host.applyBuffOutcome(host.buffManager.forceActivateBuff('INVINCIBILITY'));
      host.buffManager.fastForwardActiveTimedToMs(600);
      const firstHazard = Math.min(GAME_CONFIG.WIDTH - 280, host.player.x + 190);
      host.obstacleSpawner.spawnTestHazard('SHARED', firstHazard);
      host.obstacleSpawner.spawnTestHazard('SHARED', firstHazard + 170);
      host.syncHud();
      notice = 'Invincibility (0.60s) holds until obstacle sequence clears + 1.5s';
    },
    addHeart: () => {
      const added = host.heartInventory.addHeart();
      host.syncHud();
      notice = added ? 'Added +1 Heart' : 'Hearts already full (3/3)';
    },
    removeHeart: () => {
      const removed = host.heartInventory.consumeHeart();
      host.syncHud();
      notice = removed ? 'Removed 1 Heart' : 'Hearts already at 0';
    },
    setHearts: (count) => {
      const next = host.heartInventory.setCount(count);
      host.syncHud();
      notice = `Persisted Hearts set to ${next}/${HEART_CONFIG.MAX_HEARTS}`;
    },
    resetTestData: () => {
      host.heartInventory.setCount(0);
      host.buffManager.reset();
      host.scoreManager.setDistanceMetres(0);
      host.syncHud();
      notice = 'Reset test Hearts, Buffs & run distance (Best kept)';
    },
    simulateHazardDeath: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Only valid while PLAYING';
        return;
      }
      notice = 'Simulated lethal hazard death';
      host.triggerFatal();
    },
    simulateGapDeath: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Only valid while PLAYING';
        return;
      }
      const active = host.buffManager.getActiveBuff();
      if (active === 'WINGS' || active === 'INVINCIBILITY') {
        host.buffManager.reset();
      }
      const gapStart = Math.max(40, host.player.x - 48);
      host.obstacleSpawner.carveTestGap(gapStart, 180);
      host.player.y = WORLD_CONFIG.GROUND_Y + 6;
      host.syncHud();
      notice = 'Carved real gap & dropped player without Wings/Invinc';
    },
    openRevivalPrompt: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      if (!host.heartInventory.canRevive()) {
        notice = 'Add >= 1 Heart first to test Revival prompt';
        return;
      }
      notice = 'Opened Revival prompt via production death flow';
      host.triggerFatal();
    },
    triggerRevive: () => {
      if (host.getRunState() !== 'REVIVAL_PROMPT') {
        notice = 'Open Revival prompt first (needs >= 1 Heart)';
        return;
      }
      host.reviveRun();
      notice = 'Executed production REVIVE (3s protection)';
    },
    triggerEndRun: () => {
      if (host.getRunState() !== 'REVIVAL_PROMPT') {
        notice = 'Open Revival prompt first';
        return;
      }
      host.endRunFromPrompt();
      notice = 'Ended run into Game Over';
    },
    spawnHazard: (dimension) => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      const spawnX = Math.min(GAME_CONFIG.WIDTH - 40, host.player.x + 250);
      host.obstacleSpawner.spawnTestHazard(dimension, spawnX);
      notice = `Spawned ${dimension} hazard ahead`;
    },
    spawnGroundGap: () => {
      if (host.getRunState() !== 'PLAYING') {
        notice = 'Switch to PLAYING state first';
        return;
      }
      const startX = Math.min(GAME_CONFIG.WIDTH - 140, host.player.x + 240);
      host.obstacleSpawner.carveTestGap(startX, 128);
      notice = 'Carved 128px ground gap ahead';
    },
    setDistanceMetres: (metres) => {
      if (host.getRunState() === 'GAME_OVER') {
        notice = 'Distance locked after Game Over';
        return;
      }
      host.scoreManager.setDistanceMetres(metres);
      host.syncHud();
      notice = `World & Score Dist: ${host.scoreManager.getActualWorldDistanceMetres()} m (${host.difficultyManager.getPhase()} @ ${Math.round(host.difficultyManager.getScrollSpeed())} px/s)`;
    },
    adjustDistanceMetres: (deltaMetres) => {
      if (host.getRunState() === 'GAME_OVER') {
        notice = 'Distance locked after Game Over';
        return;
      }
      host.scoreManager.setDistanceMetres(
        host.scoreManager.getActualWorldDistanceMetres() + deltaMetres
      );
      host.syncHud();
      notice = `World & Score Dist: ${host.scoreManager.getActualWorldDistanceMetres()} m (${host.difficultyManager.getPhase()} @ ${Math.round(host.difficultyManager.getScrollSpeed())} px/s)`;
    },
    resetDifficultyProgression: () => {
      if (host.getRunState() === 'GAME_OVER') {
        notice = 'Restart run to reset difficulty';
        return;
      }
      host.scoreManager.setDistanceMetres(0);
      host.difficultyManager.reset();
      host.syncHud();
      notice = 'Reset difficulty progression & distance to 0m (LEARNING)';
    },
    getNotice: () => notice,
  };

  return new TestingModeController(bridge);
}

let panelOpenPreference = false;

export class TestingModeController {
  private readonly bridge: TestingBridge;
  private readonly root: HTMLDivElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly drawer: HTMLDivElement;
  private readonly sectionsGrid: HTMLDivElement;
  private readonly statusEl: HTMLDivElement;
  private readonly noticeEl: HTMLDivElement;
  private isOpen: boolean;
  private destroyed = false;

  constructor(bridge: TestingBridge) {
    this.bridge = bridge;
    this.isOpen = panelOpenPreference;

    this.root = document.createElement('div');
    this.root.dataset.testid = 'shift-dev-testing-mode';
    this.root.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:9999;font-family:monospace;';

    this.toggleBtn = document.createElement('button');
    this.toggleBtn.type = 'button';
    this.toggleBtn.style.cssText =
      'position:fixed;top:8px;left:50%;transform:translateX(-50%);pointer-events:auto;' +
      'background:#0a1326;color:#00f0ff;border:1px solid #00f0ff99;border-radius:4px;' +
      'padding:4px 10px;font:bold 11px monospace;cursor:pointer;letter-spacing:0.6px;';
    this.preventButtonFocusTrap(this.toggleBtn);
    this.toggleBtn.addEventListener('click', this.handleToggleClick);

    this.drawer = document.createElement('div');
    this.drawer.style.cssText =
      'position:fixed;top:40px;right:8px;width:348px;max-width:calc(100vw - 16px);max-height:calc(100vh - 50px);overflow-y:auto;' +
      'pointer-events:auto;background:rgba(7,12,26,0.94);color:#e6ffff;' +
      'border:1px solid #00f0ff88;border-radius:6px;padding:8px;font-size:11px;' +
      'box-shadow:0 8px 24px rgba(0,0,0,0.65);';

    const header = document.createElement('div');
    header.style.cssText =
      'display:flex;justify-content:space-between;align-items:center;' +
      'border-bottom:1px solid #18345e;padding-bottom:4px;margin-bottom:6px;';
    header.innerHTML =
      '<span style="color:#ffd54f;font-weight:bold;">DEV TESTING MODE</span>' +
      '<span style="color:#6f8ea8;font-size:10px;">F2</span>';
    this.drawer.appendChild(header);

    this.statusEl = document.createElement('div');
    this.statusEl.style.cssText =
      'background:#0d1a33;border:1px solid #1a3359;border-radius:4px;' +
      'padding:4px 6px;margin-bottom:5px;line-height:1.4;font-size:10px;color:#bfefff;';
    this.drawer.appendChild(this.statusEl);

    this.noticeEl = document.createElement('div');
    this.noticeEl.style.cssText =
      'min-height:13px;margin-bottom:6px;font-size:10px;color:#ffd54f;';
    this.drawer.appendChild(this.noticeEl);

    this.sectionsGrid = document.createElement('div');
    this.sectionsGrid.style.cssText =
      'display:grid;grid-template-columns:1fr 1fr;gap:6px 8px;align-items:start;';
    this.drawer.appendChild(this.sectionsGrid);

    this.addSection('Gap Protection & Rescue', [
      ['Ground Gap', () => this.bridge.spawnGroundGap()],
      ['Gap Death (No Wings)', () => this.bridge.simulateGapDeath()],
      ['Gap + Spike', () => this.bridge.spawnGapWithNearbySpike()],
      ['Trigger Rescue', () => this.bridge.triggerWingsRescue()],
      ['Gap + Invinc', () => this.bridge.spawnInvincibilityGap()],
      ['2x Gaps (Invinc)', () => this.bridge.spawnInvincibilityMultiGap()],
    ]);

    this.addSection('Single Buff Slot (Replace / Test)', [
      ['Force Shield', () => this.bridge.activateBuff('SHIELD')],
      ['Force Invinc', () => this.bridge.activateBuff('INVINCIBILITY')],
      ['Force 2X', () => this.bridge.activateBuff('MULTIPLIER_2X')],
      ['Force Wings', () => this.bridge.activateBuff('WINGS')],
      ['Cycle Next', () => this.bridge.cycleNextBuff()],
      ['Clear Slot', () => this.bridge.clearBuff()],
    ]);

    this.addSection('Safe Expiration (Invincibility)', [
      ['Timer -> 0.5s', () => this.bridge.fastForwardTimedTo500Ms()],
      ['Invinc -> Gap', () => this.bridge.triggerInvincibilityPendingGap()],
      ['Invinc -> Spike', () => this.bridge.triggerInvincibilityPendingSequence()],
      ['Refresh Timed', () => this.bridge.refreshTimedBuffs()],
      ['Expire Timed', () => this.bridge.expireTimedBuffs()],
    ]);

    this.addSection('Collectibles (Spawn Ahead)', [
      ['Heart', () => this.bridge.spawnCollectible('HEART')],
      ['Shield', () => this.bridge.spawnCollectible('SHIELD')],
      ['Invinc', () => this.bridge.spawnCollectible('INVINCIBILITY')],
      ['2X', () => this.bridge.spawnCollectible('MULTIPLIER_2X')],
      ['Wings', () => this.bridge.spawnCollectible('WINGS')],
      ['Mystery', () => this.bridge.spawnCollectible('MYSTERY')],
    ]);

    this.addSection('Mystery (60/35/5 Untouched)', [
      ['Force Shield', () => this.bridge.forceMystery('SHIELD')],
      ['Force 2X', () => this.bridge.forceMystery('MULTIPLIER_2X')],
      ['Force Invinc', () => this.bridge.forceMystery('INVINCIBILITY')],
      ['Random Roll', () => this.bridge.triggerRandomMystery()],
    ]);

    this.addSection('Hearts (Persisted)', [
      ['+1', () => this.bridge.addHeart()],
      ['-1', () => this.bridge.removeHeart()],
      ['Set 0', () => this.bridge.setHearts(0)],
      ['Set 1', () => this.bridge.setHearts(1)],
      ['Set 2', () => this.bridge.setHearts(2)],
      ['Set 3', () => this.bridge.setHearts(3)],
      ['Reset Test Data', () => this.bridge.resetTestData()],
    ]);

    this.addSection('Hazards & Revival Flow', [
      ['BLUE Spike', () => this.bridge.spawnHazard('BLUE')],
      ['ORANGE Spike', () => this.bridge.spawnHazard('ORANGE')],
      ['SHARED Spike', () => this.bridge.spawnHazard('SHARED')],
      ['Sim Hazard Death', () => this.bridge.simulateHazardDeath()],
      ['Open Revival', () => this.bridge.openRevivalPrompt()],
      ['REVIVE', () => this.bridge.triggerRevive()],
      ['END RUN', () => this.bridge.triggerEndRun()],
    ]);

    this.addSection('Difficulty & Distance', [
      ['Set 0m', () => this.bridge.setDistanceMetres(0)],
      ['Set 500m', () => this.bridge.setDistanceMetres(500)],
      ['Set 1,500m', () => this.bridge.setDistanceMetres(1500)],
      ['Set 3,000m', () => this.bridge.setDistanceMetres(3000)],
      ['Set 5,000m', () => this.bridge.setDistanceMetres(5000)],
      ['+500m', () => this.bridge.adjustDistanceMetres(500)],
      ['Reset Difficulty', () => this.bridge.resetDifficultyProgression()],
    ]);

    this.root.appendChild(this.toggleBtn);
    this.root.appendChild(this.drawer);
    document.body.appendChild(this.root);

    window.addEventListener('keydown', this.handleWindowKeyDown);
    this.syncOpenUi();
    this.update();
  }

  public update(): void {
    if (this.destroyed || !this.isOpen) {
      return;
    }

    const s = this.bridge.getSnapshot();
    const timer = s.invincibilityPending
      ? 'SAFE EXIT'
      : s.invincibilityMs > 0
        ? `${(s.invincibilityMs / 1000).toFixed(1)}s`
        : s.multiplier2xMs > 0
          ? `${(s.multiplier2xMs / 1000).toFixed(1)}s`
          : s.reviveProtectionMs > 0
            ? `Rev:${(s.reviveProtectionMs / 1000).toFixed(1)}s`
            : '-';
    const glideTag = s.wingsCrossingGap
      ? ' [CROSSING GAP]'
      : s.gapProtectionActive
        ? ' [GAP SAFE]'
        : '';
    const recoveryLabel = s.isRecoveryPattern
      ? 'ACTIVE (RECOVERY)'
      : `${s.patternsSinceRecovery}/${s.nextRecoveryThreshold}`;
    this.statusEl.innerHTML =
      `State: <b>${s.runState}</b> | Dim: <b>${s.dimension}</b> | Hearts: <b>${s.hearts}/${s.maxHearts}</b><br>` +
      `Slot: <b>${s.activeBuff ?? 'EMPTY'}</b> (${timer})${glideTag}<br>` +
      `World: <b>${s.actualDistanceMetres} m</b> | Score: <b>${s.distanceMetres} m</b> | Phase: <b>${s.difficultyPhase}</b><br>` +
      `Speed: <b>${s.scrollSpeed} px/s</b> (<b>${s.difficultyMultiplier.toFixed(2)}x</b>) | Int: <b>${s.currentPatternIntensity}</b> | Rec: <b>${recoveryLabel}</b><br>` +
      `Weights: ${s.categoryWeightsLabel} | ${s.intensityWeightsLabel}<br>` +
      `Perf: upd <b>${s.updateDurationMs}ms</b> (max <b>${s.maxUpdateDurationMs}ms</b>) | pat <b>${s.patternSelectMs}ms</b> | spn <b>${s.spawnDurationMs}ms</b><br>` +
      `Route: <b>${s.routeEvalMs}ms</b> | evals: <b>${s.routeEvaluations}</b> | hits/miss: <b>${s.cacheHits}</b>/<b>${s.cacheMisses}</b>`;

    const notice = this.bridge.getNotice();
    this.noticeEl.textContent = notice;
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    window.removeEventListener('keydown', this.handleWindowKeyDown);
    this.toggleBtn.removeEventListener('click', this.handleToggleClick);
    this.root.remove();
  }

  private addSection(title: string, actions: ReadonlyArray<readonly [string, () => void]>): void {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'background:rgba(13,26,51,0.55);border:1px solid #162e54;border-radius:4px;padding:4px 5px;';

    const label = document.createElement('div');
    label.textContent = title;
    label.style.cssText = 'color:#7beeff;font-weight:bold;font-size:10px;margin-bottom:3px;';
    wrap.appendChild(label);

    const grid = document.createElement('div');
    grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:3px;';

    for (const [text, handler] of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = text;
      btn.style.cssText =
        'background:#102244;color:#e6ffff;border:1px solid #2b4d82;border-radius:3px;' +
        'padding:2px 5px;font:10px monospace;cursor:pointer;';
      this.preventButtonFocusTrap(btn);
      btn.addEventListener('click', () => {
        handler();
        this.update();
      });
      grid.appendChild(btn);
    }

    wrap.appendChild(grid);
    this.sectionsGrid.appendChild(wrap);
  }

  private preventButtonFocusTrap(btn: HTMLButtonElement): void {
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => btn.blur());
  }

  private handleToggleClick = (): void => {
    this.toggle();
  };

  private handleWindowKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'F2' && !event.repeat) {
      event.preventDefault();
      this.toggle();
    }
  };

  private toggle(): void {
    this.isOpen = !this.isOpen;
    panelOpenPreference = this.isOpen;
    this.syncOpenUi();
    this.update();
  }

  private syncOpenUi(): void {
    this.drawer.style.display = this.isOpen ? 'block' : 'none';
    this.toggleBtn.textContent = this.isOpen ? 'DEV TEST: ACTIVE [F2]' : 'DEV TEST [F2]';
    this.toggleBtn.style.borderColor = this.isOpen ? '#ffd54f' : '#00f0ff99';
    this.toggleBtn.style.color = this.isOpen ? '#ffd54f' : '#00f0ff';
  }
}
