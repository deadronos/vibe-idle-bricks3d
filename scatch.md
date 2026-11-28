# Next Issues Roadmap (`scatch.md`)

Organized execution batches for upcoming work on **Idle Bricks 3D**.

## Umbrella Issues

- **#102** — [Umbrella] P0 Runtime Bugs, Memory Leaks & Physics Correctness
- **#107** — [Umbrella] Rendering Performance & 3D Graphics Optimization
- **#111** — [Umbrella] UI/UX, Mobile Layout & Accessibility Polish
- **#116** — [Umbrella] Gameplay Balance, Core Loop & Game Scope
- **#122** — [Umbrella] Code Quality, Cleanup & Maintainability

---

## Batch 1 — P0 Stability, Leaks & Data Correctness (Done)

> Goal: Eliminate console errors, GPU memory leaks, visual scaling bugs, and save/prestige data loss.

- [x] **#103** — Fix per-frame `ReferenceError: stepBallFrame is not defined` worker crash loop (`#102`, PR `#128`)
- [x] **#104** — Fix 60 fps `GameScene` re-renders and per-frame GPU geometry leak in `Arena` (`#102`, PR `#127`)
- [x] **#105** — Fix `BallsInstanced` 4x double-scaling bug and hardcoded white color (`#102`, PR `#125`)
- [x] **#106** — Fix `performPrestige` wiping achievements/settings and align Wave 5 prestige threshold (`#102`, PR `#126`)

---

## Batch 2 — Mobile & Desktop UX Blockers (Done)

> Goal: Make the HUD clean, readable, and fully interactive on both desktop and mobile (`390×844`).

- [x] **#112** — Fix mobile bottom-bar overlap occluding Pause button and Achievements panel (`#111`, PR `#131`)
- [x] **#113** — Refine desktop HUD sizing (`upgrades-panel` width), spacing, and bottom hint legibility (`#111`, PR `#130`)
- [x] **#114** — Guard global keyboard shortcuts (`Space`, `U`) when modals are open or inputs are focused (`#111`, PR `#129`)

---

## Batch 3 — 3D Rendering Performance & Visual Fidelity (Done)

> Goal: Slash draw calls (~2,200+ → <20), remove 60 fps React state churn, and tune effects/contrast.

- [x] **#108** — Instance `GeometricBackground` blocks and gate `MeshReflectorMaterial` by `graphicsQuality` (`#107`, PR `#135`)
- [x] **#109** — Refactor `FloatingText` off 60 fps React `setState` and improve number contrast (`#107`, PR `#134`)
- [x] **#110** — Short-circuit `ParticleSystem` when idle and fix particle glow / bloom threshold (`#107`, PR `#133`)
- [x] **#86** — _(Pre-existing)_ Reduce oversized production chunks (PR `#136`)

---

## Batch 4 — Gameplay Feel, Combo & Economy Balance (Done)

> Goal: Fix the broken combo trigger, smooth out progression curves, and make special bricks readable.

- [x] **#117** — Fix Combo system trigger so consecutive hits within 3s build combo (`#116`, PR `#137`)
- [x] **#118** — Rebalance upgrade cost curves vs. wave income and cap/sub-step ball speed (`#116`, PR `#139`)
- [x] **#119** — Differentiate special brick types (`golden`, `armor`, `explosive`) visually across damage states (`#116`, PR `#138`)

---

## Batch 5 — Audio, Controls & Codebase Hygiene (Done)

> Goal: Wire up sound, add missing player controls/toasts, and remove dead code & tech debt.

- [x] **#115** — Add missing HUD/Settings controls (Reset Save, PerfOverlay toggle, Crit/Prestige stats) and visual toasts (`#111`, PR `#142`)
- [x] **#120** — Implement Web Audio synthesized SFX wired to the `enableSound` setting (`#116`, PR `#141`)
- [x] **#123** — Clean up dead code (`Brick.tsx`, root `patch_*.cjs`), broken `rectAreaLight` props, and dual Rapier brick sync (`#122`, PR `#140`)
- [x] **#84** — _(Pre-existing)_ Make `SettingsPanel` SAB controls ESM-safe (PR `#142`)
- [x] **#85** — _(Pre-existing)_ Add explicit Rapier teardown when physics disabled (PR `#140`)
- [x] **#87** — _(Pre-existing)_ Remove placeholder skipped mobile drawer e2e spec (PR `#140`)

---

## Batch 6 — Core Loop & Game Scope Expansion (Done)

> Goal: Deepen active + idle replayability once stability, performance, and balance are solid.

- [x] **#121** — Expand core gameplay scope: click-to-damage, wave formations/bosses, ball types, and prestige perks (`#116`, PR `#143`)
