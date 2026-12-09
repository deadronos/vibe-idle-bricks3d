# Learning Log

Use this file to capture fixes, learnings, and documentation follow-ups so future work benefits from the last resolved issue instead of re-solving it.

## What to record

Add an entry here when any of these happen:

- A bug is found and fixed.
- A behavior change affects how the repo should be used.
- A documentation gap is discovered and closed.
- A test or validation step reveals a new pattern worth remembering.

## Entry template

```md
## YYYY-MM-DD — short title

- Symptom: what went wrong.
- Fix: what changed.
- Docs updated: which file(s) were updated.
- Follow-up: any test, rule, or workflow improvement that should persist.
```

## Practical rule

If a fix changes future agent behavior, update this file and the relevant guidance file in `docs/agents/` in the same change.

## 2026-12-09 — remove runaway Rapier contact impulses and normalize ball speed

- Symptom: In Rapier physics mode, balls accelerated uncontrollably on brick hits (multiplying speed ~10x per contact), tunneled out of the arena, and ignored live Ball Speed upgrades.
- Fix: Removed the redundant `applyImpulse(ballId, normal * speed)` call on brick contacts in `src/engine/FrameManager.tsx`, enabled CCD (`setCcdEnabled(true)`) on dynamic ball bodies in `src/engine/rapier/body-management.ts`, and added `normalizeBallSpeeds(targetSpeed)` after each Rapier step to maintain exact target breakout speed and clamp out-of-bounds drift inside the arena.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: Keep real-Rapier collision speed-stability and speed-upgrade assertions in `src/test/rapier.initial-ball.test.ts`.

## 2026-12-09 — scale Rapier velocities and prevent ball sleeping

- Symptom: On a fresh save (`DEFAULT_BALL_SPEED = 0.1`), the initial ball appeared completely frozen in the browser in both Rapier and Standard physics modes.
- Fix: Converted store per-60Hz-frame velocities (`* 60` / `/ 60`) at the `FrameManager` <-> Rapier boundary, guarded readback against zeroed velocities, and disabled rigid-body sleeping (`setCanSleep(false)`) and linear damping (`setLinearDamping(0)`) on dynamic Rapier ball bodies in `src/engine/rapier/body-management.ts`.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: Always test Rapier integration with `createInitialBall(DEFAULT_BALL_SPEED)` (not just synthetic unit-per-second velocities) and verify fresh saves in a real browser.

## 2026-12-09 — v0.2.0 progression, UX/a11y, rendering, and architecture fixes

- Symptom: 14 tracked issues spanning prestige multiplier drops on perk spend (#152), newly unlocked ball types not updating active balls (#157), missing keyboard brick tapping (#158) and mobile onboarding (#159), uninstanced legacy balls (#160), DPR-only auto quality (#161), transparent brick sorting & fixed floating-text pool (#162), impure hit reducers & monolithic persistence (#163), stale announcement timers (#164), missing WebGL/E2E regression suites (#165, #166), ambiguous bulk upgrade caps (#167), uncapped collateral VFX/audio (#168), and eager Rapier chunk loading (#169).
- Fix: Resolved all 14 issues via PRs #178–#191: derived `prestigeMultiplier` from lifetime `totalVibeCrystalsEarned` and applied it to wave rewards; reassigned live balls on type unlock; added keyboard brick targeting/tapping and dismissible mobile guidance; unified legacy balls on `BallsInstanced`; added capability + FPS adaptive quality and batched neon background; switched opaque bricks to `transparent={false}` and demand-mounted floating text; separated pure hit reducers (`{ nextState, effects }`) and persistence modules with required composed store actions; added token-guarded announcement timers; added headless WebGL and E2E progression/pause/persistence suites; clarified bulk upgrade quantities/cap states; added collateral VFX/audio budgets and persisted `soundVolume`/`effectsIntensity` sliders; and deferred `RapierPhysicsSystem` off the initial critical path with loading/error UI.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: When testing capability-based `auto` graphics presets, always verify 2–4 core non-mobile hosts (matching GitHub Actions Linux runners) so default settings and `isDefaultPersisted` checks do not diverge between local multi-core machines and CI.

## 2026-11-30 — enforce one live-ball capacity

- Symptom: Store and Rapier entrypoints could create more live balls than quality-based instancing capacity, allowing `mesh.count` to omit physically active state.
- Fix: Enforce `MAX_BALL_COUNT` for direct, queued, forced, upgraded, prestige, and Rapier ball creation; reserve it in instanced rendering and treat queued balls as reserved in upgrade UI.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: Test direct and queued spawn boundaries, actual Rapier body counts, all quality capacities, mixed `mesh.count` values, persistence caps, and per-instance radii together for future capacity changes.

## 2026-11-30 — freeze frame-loop mutations while paused

- Symptom: `FrameManager` processed ball spawn queues and combo expiry before the pause guard, mutating balls, timers, and combo state while paused.
- Fix: Return on paused frames before queue processing, combo expiry, physics stepping, or store updates; retain all existing work on the next unpaused frame.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: Keep FrameManager regressions focused on observable paused-world invariants, including entity queues, score timers, and combo values, rather than only the pause flag.

## 2026-11-30 — frame-rate independent Rapier stepping

- Symptom: Rapier ignored the render delta and advanced once per frame at its default 60 Hz timestep, changing trajectories at 30 Hz and 120 Hz and failing to account for stalls consistently.
- Fix: Configure Rapier for a 120 Hz timestep, accumulate render time with an eight-substep cap, discard excess stall time, and reset fractional carry on pause. Select the compat package's named initializer when its default export is an object so the async system works from a cold start.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: Keep deterministic trajectory coverage at 30/60/120 Hz, stall-cap coverage, cold-start async initialization, and paused-frame/reset assertions together with future Rapier timing changes.

## 2026-11-30 — preserve transient contacts across Rapier substeps

- Symptom: Fixed-step batches drained contacts only once at the end of a render, so an overlap detected during an early 120 Hz substep could disappear before 30 Hz or 60 Hz FrameManager processing.
- Fix: Probe runtime contacts and overlap fallback after every internal fixed substep, deduplicate ball-brick pairs within the render batch, expose that batch once at render-level drain, and clear pending contacts when the accumulator resets or the world is destroyed.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: Keep end-to-end damage equivalence at 30/60/120 Hz and verify PoC contact events survive into brick damage, not only into body-state observations.

## 2026-11-30 — contain Rapier balls inside the arena

- Symptom: Rapier worlds had ball and brick bodies but no arena colliders, allowing dynamic bodies to leave the playable volume; compat colliders attached by numeric parent handle could also be created without a rigid-body parent.
- Fix: Register six elastic static cuboid planes for world lifetime, remove them during teardown, keep their handles out of the entity contact map, and attach dynamic/fixed colliders through body objects with handle fallback for older runtimes.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: Keep deterministic six-direction reflection tests at 30/60/120 Hz and assert that wall contacts never enter ball-brick damage processing.

## 2026-11-30 — recover corrupt primary persistence

- Symptom: A malformed primary save prevented the valid `:meta` snapshot from being parsed, so Zustand received corrupt JSON during rehydration.
- Fix: Parse the primary and meta snapshots independently, recover valid meta data when the primary is missing or malformed, and return no snapshot when both are unusable.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: Keep focused storage tests for corrupt primary, missing primary, corrupt both, and valid-primary precedence without changing rehydration or `isDefaultPersisted` policy.

## 2026-11-30 — deterministic validated save rehydration

- Symptom: Persisted saves could leave hydration incomplete, retain fractional or oversized counters, replace default settings with partial legacy objects, and schedule environment-dependent retry/revalidation work.
- Fix: defer Zustand's raw save merge, validate persisted fields in one synchronous patch, normalize counter domains and ball caps, merge validated settings over current defaults, and make every storage outcome ready without timers.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: keep persistence regressions focused on real Zustand rehydrate calls so omitted legacy fields and malformed storage error paths cannot be hidden by direct helper tests.

## 2026-11-30 — comprehensive persisted default detection

- Symptom: Meta snapshot fallback could treat saves with only prestige, settings, click damage, or other persisted progression fields as default and replace them with an older snapshot.
- Fix: compare every meaningful persisted field, including nested settings and prestige perks, against current defaults while treating valid save timestamps as non-progress metadata and allowing omitted legacy fields to retain their defaults.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: when adding a persisted field, add it to default detection and its focused persistence tests in the same change.

## 2026-11-30 — evidence-based improvement audit

- Symptom: The previous roadmap ended with completed work while untracked review findings remained around persistence recovery, pause semantics, Rapier parity, progression, accessibility, rendering budgets, and cross-system tests.
- Fix: audit state, rendering, gameplay, UI, build output, and real desktop/mobile browser behavior; create deduplicated P1/P2 issues and replace `scatch.md` with dependency-aware implementation batches.
- Docs updated: `scatch.md` and `docs/agents/learning-log.md`.
- Follow-up: verify save recovery, frame invariants, 30/60/120 Hz physics, active roster behavior, accessibility, WebGL draw/resource budgets, and the full progression-persistence loop with each corresponding issue.

## 2026-11-28 — consolidate agent instructions

- Symptom: Repository guides disagreed on commands and test placement. Wildcard instructions also applied a PowerShell task loop and Playwright test rules to unrelated work.
- Fix: Use pnpm commands and Vitest test placement from the validation guide. Use the spec workflow only when a design or plan is needed, with artifacts under `memory/designs/` and `memory/tasks/`. Remove the TaskSync loop and keep Playwright guidance linked from the dedicated prompt.
- Follow-up: Check `package.json`, `vite.config.ts`, and the CI workflows before changing setup or testing guidance.

## 2026-11-28 — single-owner Rapier lifecycle and dead-code cleanup

- Symptom: `FrameManager` and `useInstancedBricks` both registered Rapier bricks, disabling physics only destroyed the world on unmount, and initialization could finish after a runtime toggle-off. Dead component/patch files, an uninitialized area-light setup, a stale prestige selector, and a skipped mobile-drawer placeholder also remained.
- Fix: make `FrameManager` the sole owner of Rapier ball/brick registration, destroy and reset its runtime refs on every enabled-to-disabled transition, and discard late initialization results. Remove the dead files and unsupported area lights, and target `.prestige-trigger.available` in reduced-motion styles.
- Docs updated: `README.md`, `docs/SRC_FILES_OVERVIEW.md`, `docs/jules/ideas.md`, and `docs/agents/learning-log.md`.
- Follow-up: `src/test/framemanager.rapier.test.tsx` covers toggles, clean re-registration, and late initialization; `src/test/useInstancedBricks.test.tsx` prevents rendering/physics ownership from drifting back together; background and CSS regressions guard the cleanup.

## 2026-11-28 — synthesized audio with gesture-based autoplay unlock

- Symptom: `settings.enableSound` was persisted and exposed in settings, but no sound engine consumed gameplay events.
- Fix: add a small Web Audio synthesizer outside the deferred 3D scene, create/resume its `AudioContext` only from enabled user interactions, and synthesize bus-driven brick, critical, upgrade, and wave effects. Brick-hit pitch follows the store combo multiplier; progression events carry no spatial payload.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: `src/test/SoundEffects.test.tsx` covers settings, delayed/rejected autoplay resume, combo pitch, all effect sounds, and cleanup; progression tests verify purchase/wave events fire only for successful actions.

## 2026-11-28 — time-based brick hit combos

- Symptom: `applyHits` only updated combo state when at least two bricks were hit in one frame, so a single-ball game could never start a combo.
- Fix: count each valid hit, start a combo on the first hit, continue it when consecutive hits are at most 3000 ms apart, and restart it after the window expires. Re-key the combo count for a short pulse while keeping the display container mounted.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: `src/test/progression/hits.test.ts` covers single hits across frames, the inclusive three-second boundary, expiry, batched hits, and missing bricks; `src/test/ComboDisplay.test.tsx` covers visibility and smooth updates.

## 2026-11-28 — preserve special brick identity across damage states

- Symptom: the shared instanced-brick material and hardcoded orange damage color made golden, armor, explosive, and normal bricks look identical below half health.
- Fix: derive damage colors by darkening/desaturating each brick's own hue, group instances by type, and use type-specific materials plus subtle golden shimmer and explosive pulse animations.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: `src/test/bricks.utils.test.ts` guards hue-preserving damage colors and `src/test/useInstancedBricks.test.tsx` covers grouped instance colors, type-local picking/hover, reordering, materials, low quality, and animation.

## 2026-11-28 — rebalance progression and guard high-speed collision

- Symptom: additive damage quickly fell behind wave health while exponential upgrade costs outpaced linear score rewards; unrestricted Euler movement could skip bricks, and Wave 5 prestige awarded only a 10% permanent bonus.
- Fix: lower wave health scaling to 8% per wave and score scaling to 15%; rebalance upgrade bases/rates and apply at least 35% damage growth per level. Persist an explicit damage level with legacy-save fallback, cap ball speed at 0.3, and sub-step collision movement below the thinnest brick dimension. Wave 5 prestige now awards five crystals at 25% score bonus each.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: progression, rehydration, UI, and high-speed collision tests cover bulk damage purchases, the speed cap, legacy saves, prestige rewards, and tunneling prevention.

## 2026-11-28 — idle instanced particle uploads and selective bloom

- Symptom: `ParticleSystem` rewrote every instance matrix each frame, scanned the full pool with `.find()` for each spawn, and had no emissive color; Bloom's `0.15` luminance threshold also bloomed ordinary scene highlights.
- Fix: initialize a free-index stack and `activeCount`, hide the pool once, reuse expired slots, and return before matrix/color uploads when no particles are active. Give particles a white emissive color and raise Bloom's luminance threshold to `0.85`.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: `src/test/ParticleSystem.test.tsx` covers idle uploads, pool capacity/reuse, search-free spawning, and emissive styling; `src/test/gameScene.rendering.test.tsx` guards the Bloom threshold.

## 2026-11-28 — pool imperative floating damage labels

- Symptom: floating damage numbers cloned vectors and called React `setItems` every frame, while each label allocated an `Euler` and registered a separate frame loop; brick-colored fills were hard to read.
- Fix: render one fixed pool of Drei text meshes, mutate their transforms/opacity from one `useFrame` with reusable scratch objects, and use white/cyan normal labels plus larger gold critical labels. Critical-hit metadata now travels with batched damage into the effect event.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: `src/test/floatingText.test.tsx` guards the single frame loop, no frame-driven React renders, pool reuse, fading/billboarding, and critical styling; `src/test/progression/hits.test.ts` guards critical event propagation.

## 2026-11-28 — instance the geometric background

- Symptom: the background rendered more than 1,700 solid blocks as separate React/Three.js objects, created per-block edge geometries and materials, and rendered a 1024px reflection pass at every graphics quality.
- Fix: render all solid blocks through one instanced mesh with per-instance colors, merge neon edges into one vertex-colored line geometry, reserve `MeshReflectorMaterial` for High quality at 512px, and release manually created geometries/materials on unmount.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: `src/test/geometricBackground.test.tsx` covers batching, instance transforms/colors, edge counts, quality gating, and resource disposal.

## 2026-11-28 — defer and split the 3D production bundles

- Symptom: Vite 8.4 / Rolldown warned about the 1,477.53 kB application entry and the 4,335.10 kB Rapier compatibility bundle; everything was loaded before the HUD could render.
- Fix: lazy-load `GameScene` and its Bloom effects, and configure `build.rolldownOptions.output.codeSplitting` groups for React, Three.js core/renderer, React Three Fiber/Drei, postprocessing, and Rapier. Vendor groups use a 450 kB target and `includeDependenciesRecursively: false` so shared state dependencies cannot pull the 3D libraries into the initial entry.
- Bundle metrics (Vite 8.4.0, minified JS):

  | Metric                                    |            Before |              After |
  | ----------------------------------------- | ----------------: | -----------------: |
  | Initial JS (entry, React vendor, runtime) |       1,477.53 kB |          262.30 kB |
  | Initial JS gzip                           |         422.61 kB |           81.77 kB |
  | Deferred game scene                       | 1,477.53 kB entry |          172.24 kB |
  | Three.js core / renderer                  |             entry | 383.11 / 365.03 kB |
  | React vendor                              |             entry |          218.23 kB |
  | Rapier compatibility chunk                |       4,335.10 kB |        4,335.10 kB |
  | Chunks over 500 kB                        |                 2 |                  1 |

  Initial JS decreased 82.3% raw and 80.7% gzip. Rapier stays deferred and grouped but remains one 4,335.10 kB chunk because `@dimforge/rapier3d-compat` embeds its WASM as base64 in a single module; splitting an individual module further is not supported. This is the one justified size warning, so the global warning limit remains 500 kB.

- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: `src/test/App.lazy.test.tsx` verifies HUD-first loading and `src/test/gameScene.rendering.test.tsx` covers conditional deferred Bloom loading. A headless Chrome production smoke check loaded the split GameScene/Three.js graph and initialized Rapier 0.21.0 with no console errors. Re-measure both initial static imports and deferred chunk graphs after future dependency or lazy-loading changes.

## 2026-11-28 — guard global shortcuts during UI interaction

- Symptom: Space and U triggered game shortcuts while users were operating form controls or an open modal.
- Fix: ignore both shortcuts when their target or focused element is inside an input, select, textarea, button, or contenteditable region, or when any `[role="dialog"]` is present.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: `src/test/useKeyboardShortcuts.test.tsx` covers each control, nested button/contenteditable content, open dialogs, focused-element fallback, and normal shortcut behavior.

## 2026-11-28 — desktop HUD panel layout regression coverage

- Symptom: the desktop upgrades panel relied on a content-driven `min-width` and independent viewport centering, which allowed it to crowd the arena and nearly touch the stats panel.
- Fix: constrain the upgrades width and group the desktop stats, upgrades, and achievements panels in one scrollable right-side flex stack with consistent gaps; give the instructions a translucent, higher-contrast pill.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: `src/test/ui.desktopHud.test.tsx` checks the desktop panel grouping, width constraints, instruction styling, and compact HUD behavior without changing the mobile media-query rules.

## 2026-11-28 — reserve space for the mobile bottom HUD stack

- Symptom: the fixed quick-upgrades row overlapped Pause and Achievements at mobile widths; inherited button margins and emoji sizing also made the toolbar taller than its 44px touch targets.
- Fix: stack Achievements and Pause in the mobile flex layout above a 44px quick-upgrade row, reserve toolbar and safe-area space in the container padding, use a distinct upgrades arrow, and center the drawer handle above its header.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: `src/test/mobileLayout.test.ts` guards the mobile layout and drawer-handle rules; browser verification at 390x844 checks HUD bounds, Pause interaction, and handle centering.

## 2026-11-28 — keep frame physics out of React scene subscriptions

- Symptom: non-Rapier physics replaced the Zustand ball array every frame, re-rendering `GameScene` and allocating undisposed arena edge geometry 60 times per second.
- Fix: subscribe the scene only to stable settings/entity state, compare ball render identity/appearance in `BallsLayer`, and read current ball positions directly inside `Ball`'s `useFrame`; memoize arena box/edge geometry and dispose both on unmount.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: rendering tests simulate repeated store position updates and assert stable scene/arena render counts, geometry reuse/disposal, and direct mesh movement.

## 2026-11-28 — dedicated physics worker bundle

- Symptom: the `multithreading` package serialized `simulateStep` without its module imports, causing `ReferenceError: stepBallFrame is not defined` and a retry every frame.
- Fix: run the kernel in a dedicated Vite-bundled module worker, terminate and disable that runtime on worker errors, and allocate transfer buffers only when the runtime is usable.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: worker regressions are covered in `src/test/multithread.runtime.test.ts` and `src/test/framemanager.multithread.test.tsx`.

## 2026-06-18 — dependency upgrade lint compatibility

- Symptom: upgrading the toolchain surfaced a `react-hooks/set-state-in-effect` error in `SettingsPanel`, and the prior lockfiles also resolved `postprocessing@6.39.0`, which warned about `three@0.184.0`.
- Fix: moved the SAB status refresh trigger from the mount effect to the modal ref callback so the settings panel still refreshes on open without tripping the new React hooks lint rule, then refreshed the npm and pnpm lockfiles so both resolve `postprocessing@6.39.1`.
- Docs updated: `README.md`, `memory/techContext.md`, `docs/agents/learning-log.md`.
- Follow-up: after future dependency bumps, watch for React compiler lint rules becoming stricter even when runtime behavior stays correct, and keep both tracked lockfiles synchronized.

## 2026-11-28 — instanced ball scale and colors

- Symptom: `BallsInstanced` created spheres at the requested radius and then applied the same radius again in the instance matrix, making balls four times too small at the default radius; its material also ignored per-ball colors.
- Fix: use a unit-radius sphere with the existing instance scale, and populate `instanceColor` from the store's ball entities by ball ID.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: keep `src/test/BallsInstanced.test.tsx` covering the geometry/matrix scale combination and ID-based color assignment when changing instanced ball rendering.

## 2026-11-30 — Rapier visual and contact radii

- Symptom: Rapier fallback overlap detection used a fixed `0.5` contact radius, while instanced rendering applied one shared radius to every ball state.
- Fix: retain each ball's collider radius in the body manager, emit it with `BallState`, compare AABB distance against that radius, and scale each unit-sphere instance from its corresponding state while keeping colors keyed by ball ID.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: radius threshold tests cover `0.1`, `0.25`, `0.5`, and `1.0`, and instancing tests cover mixed state radii without changing arena boundaries or instance capacity.

## 2026-11-28 — prestige reset and Wave 5 gate

- Symptom: `performPrestige` rebuilt default state without restoring unlocked achievements or settings, and the reward formula allowed prestige before the UI's stated Wave 5 requirement.
- Fix: preserve `unlockedAchievements` and `settings` during prestige, and gate rewards with the shared `PRESTIGE_MIN_WAVE` constant used by both prestige UI components.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: prestige tests cover the Wave 5 reward boundary and persistence of achievements/settings; keep eligibility checks aligned with the shared constant.

## 2026-11-28 — settings feedback, reset confirmation, and toasts

- Symptom: Settings exposed SAB Initialize/Shutdown actions that only logged failures to the console, had no Reset Save affordance, and the FPS overlay was URL-only; achievement and offline-earning messages were only written to an sr-only live region.
- Fix: report SAB success/error inline (`role=status`/`role=alert`), verify the runtime's actual initialized state and disable actions accordingly, add a confirmed Reset Save flow, move `PerfOverlay` under `UI` with a Settings checkbox (keeping `?perf=1`), add visual auto-dismissing toasts for new achievements and announcements, and surface crit chance plus prestige multiplier in `StatsPanel`.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: `src/test/settingspanel.test.tsx` and `src/test/ui.toasts.test.tsx` cover reset confirmation, overlay wiring, toast dedupe/dismissal, and SAB success/failure paths; keep the visual toast region `aria-hidden` so the existing sr-only live region remains the single announcement source.

## 2026-11-28 — issue #121: clicks, formations, ball types, and prestige perks

- Symptom: bricks could only be damaged by balls, every wave used the same box layout, all balls behaved identically, and prestige crystals had no spend sink.
- Fix: route instanced brick clicks through `clickBrick` + a score-funded tap-damage upgrade; cycle box/pyramid/hollow-cube/spiral/shielded-core formations with a boss brick every fifth wave; unlock piercing/splash/sniper balls by wave and apply armor bypass, splash damage, and bonus crit in the hit pipeline; add persistent prestige perks for starting balls, offline earnings, crit damage, and per-wave damage.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: `src/test/issue121.features.test.ts` covers click damage, formations/bosses, ball-type effects, and perk purchases; `src/test/persistence/rehydrate.test.ts` covers perk/ball-type restoration.
