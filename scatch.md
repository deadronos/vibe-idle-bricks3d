## Next Issues Roadmap

Audit completed on 2026-11-30. Existing issues #102-#123 and their follow-up PRs are closed;
this roadmap covers the next verified work.

## Audit Baseline

- `pnpm run lint` passed.
- `pnpm run typecheck` passed.
- `pnpm run test:run` passed: 64 files and 460 tests.
- `pnpm run build` passed; the deferred Rapier compatibility chunk remains about 4.3 MB
  minified / 1.67 MB gzip.
- Browser checks covered desktop and 390x844 mobile layouts. No reproducible instanced-ball
  flicker was observed after the previous fix, but the current suite cannot assert flicker,
  draw calls, DPR output, or GPU resource lifetime.

## Batch 1 - Save Integrity and Rehydration

> Goal: guarantee that corrupt or legacy saves recover safely and cannot create invalid runtime
> state.

- [ ] **#148** - [P1] Recover meta save when primary persistence is corrupt
- [ ] **#149** - [P1] Make save rehydration deterministic and validated
- [ ] **#150** - [P1] Align meta snapshot default detection with the persisted schema

Exit criteria:

- Corrupt, missing, and legacy saves all reach a ready state.
- Ball counts and other persisted counters are normalized before state use.
- Meta recovery cannot overwrite meaningful current progress.

## Batch 2 - Frame-Loop and Rapier Correctness

> Goal: make paused and Rapier gameplay deterministic, bounded, and visually honest.

- [ ] **#151** - [P1] Freeze combo and ball-spawn timers while paused
- [ ] **#153** - [P1] Make Rapier stepping frame-rate independent
- [ ] **#154** - [P1] Add arena boundary colliders to Rapier mode
- [ ] **#155** - [P1] Keep Rapier visual and contact radii aligned
- [ ] **#156** - [P1] Remove silent visual truncation of live balls

Exit criteria:

- Paused frames do not mutate gameplay timers or queues.
- 30/60/120 Hz produce equivalent simulation trajectories.
- Every live ball is in bounds, collides at its rendered radius, and remains visible.

## Batch 3 - Economy, Progression, and Accessibility

> Goal: make progression promises match gameplay and allow all players to use active controls.

- [ ] **#152** - [P1] Make prestige multiplier policy consistent across earnings and perks
- [ ] **#157** - [P1] Apply newly unlocked ball types to the active roster
- [ ] **#158** - [P1] Add keyboard-accessible brick tapping
- [ ] **#159** - [P1] Preserve onboarding guidance on mobile

Exit criteria:

- Prestige applies according to one documented policy.
- Advertised ball unlocks immediately affect the active roster.
- Keyboard and mobile users have equivalent active controls and onboarding.

## Batch 4 - Rendering and Performance Budgets

> Goal: remove avoidable CPU/GPU work without reducing gameplay readability.

- [ ] **#160** - [P2] Instance legacy balls and remove per-ball store scans
- [ ] **#161** - [P2] Add adaptive quality and budget the neon background
- [ ] **#162** - [P2] Reduce transparent brick sorting and floating-text resource overhead
- [ ] **#169** - [P2] Reduce the Rapier production-load footprint

Exit criteria:

- Record draw-call, frame-time, renderer-memory, DPR, and transfer budgets.
- High-cost effects respond to measured performance instead of DPR alone.
- Opaque bricks and inactive floating labels do not consume avoidable rendering work.

## Batch 5 - State and UI Maintainability

> Goal: make gameplay transitions pure, composed stores explicit, and feedback deterministic.

- [ ] **#163** - [P2] Separate pure game reducers, effects, and persistence orchestration
- [ ] **#164** - [P2] Prevent stale UI announcement timers from clearing newer messages

Exit criteria:

- Store reducers return state/effects without performing rendering side effects during commit.
- Persisted-schema, offline-economy, and initialization concerns have clear ownership.
- Composed store actions are required by the public type contract.

## Batch 6 - Gameplay UX, VFX, and Regression Coverage

> Goal: close the feedback and test gaps that let cross-system regressions pass.

- [ ] **#165** - [P2] Add WebGL, flicker, and resource-lifetime regression coverage
- [ ] **#166** - [P2] Add an end-to-end progression, pause, and persistence scenario
- [ ] **#167** - [P2] Clarify bulk upgrade quantities and capped outcomes
- [ ] **#168** - [P2] Cap and normalize collateral VFX and add audio intensity controls

Exit criteria:

- Tests cover full progression and persistence, not only isolated slices.
- Render tests include real WebGL resource, frame, and visual stability checks.
- Upgrade, explosion, and audio feedback stay clear under high ball and combo loads.

## Execution Order

1. Complete Batch 1 before persistence or schema refactors.
2. Complete Batch 2 before tuning frame-rate, VFX, or quality presets.
3. Complete Batch 3 before adding more progression content.
4. Complete Batches 4-6 in small, independently verifiable PRs.

Do not close an issue based only on code inspection. Each issue should include focused tests,
production-build checks, and browser or WebGL verification where the behavior is visual.
