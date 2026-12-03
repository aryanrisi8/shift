# SHIFT

**SHIFT** is a 2D dimension-switching endless runner built for desktop and mobile browsers, targeting eventual publication on CrazyGames.

> **Status:** Day 4 of development — distance-based scoring, persistent best distance, instant-death collision, Game Over screen, and scene restart loop.

---

## Technology Stack

- **Game Engine:** Phaser `3.90.0` (Arcade Physics)
- **Language:** TypeScript `7.0.2` (strict mode)
- **Build Tool:** Vite `8.4.1`

---

## Getting Started

### Installation

```bash
npm install
```

### Development Server

```bash
npm run dev
```

Starts the Vite development server (default `http://localhost:5173/`).

### Type-Checking

```bash
npm run typecheck
```

Runs `tsc --noEmit` across `src/`.

### Production Build & Preview

```bash
npm run build
npm run preview
```

---

## Current Implementation Status

- Centered responsive `960 × 540` canvas (`Phaser.Scale.FIT`, `Phaser.Scale.CENTER_BOTH`) with aspect ratio preservation and scroll prevention.
- `DimensionManager` authoritative state (`BLUE` / `ORANGE`), `100ms` switch cooldown, and event notifications.
- Edge-triggered dimension switching (`Shift` or `E`) working both on the ground and mid-air without resetting player position, velocity, or jump state, plus a `100ms` jump buffer for responsive landings.
- Distinct `BLUE` (cool navy/cyan orthogonal) and `ORANGE` (warm dark/amber diagonal) visual themes, snappy `80ms` screen/background transitions, and HUD indicator.
- Real ground collision gaps & chasm fall detection (`GroundSegment` chunks with `FALL_DEATH_Y`), plus procedural gap and reward-platform variants.
- Data-driven `PatternGenerator` and `ObstacleSpawner` (`156` fairness-verified patterns across `JUMP`, `SWITCH`, `COMBINATION`, and `RECOVERY`) featuring shared neutral hazards active in both dimensions, five platform elevations (`LOW 60px`, `MID 96px`, `HIGH 136px`, `SKY 180px`, `APEX 224px`), `SHORT`/`MEDIUM`/`LONG` platforms, multi-size spike formations, cross-dimension platform-mounted hazards, and optional collectible reward platforms.
- Collectibles & single-slot `BuffManager` (`BuffHud` upper-right status card): `HEART` (persistent extra life, max `3` stored in `shift_hearts`), `SHIELD` (1-hit hazard absorb), `INVINCIBILITY` (6s hazard immunity), `MULTIPLIER_2X` (12s doubled distance score), `WINGS` (rare 1-use automatic ground-gap rescue), and `MYSTERY` (weighted `60%` Shield / `35%` 2X / `5%` Invincibility); collecting a new buff immediately replaces the active buff slot while Hearts remain independent.
- Distance-based scoring (`100` world pixels = `1 m`) with persistent `localStorage` best record (`shift_best_distance`), interactive Heart revival screen (`REVIVE` with `3s` protection vs `END RUN`), Game Over overlay, and clean `GameScene` restart via `Space`, `Enter`, or click.

---

## Controls Implemented So Far

| Input | Action |
|---|---|
| `Space` | Jump during gameplay / Restart on Game Over |
| `Shift` / `E` | Switch between `BLUE` and `ORANGE` dimensions (`100ms` cooldown) |
| `R` / `Enter` | Revive when Revival prompt is shown (consumes 1 Heart) |
| `X` / `Esc` | End Run from Revival prompt |
| `Enter` / `RESTART` | Restart after Game Over |

---

## Remaining Planned Features

- **Day 5+:** Progressive difficulty and speed scaling.
- Main menu, audio/SFX, and mobile touch controls.
- CrazyGames SDK integration and release polish.
