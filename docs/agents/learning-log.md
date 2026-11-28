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

## 2026-11-28 — prestige reset and Wave 5 gate

- Symptom: `performPrestige` rebuilt default state without restoring unlocked achievements or settings, and the reward formula allowed prestige before the UI's stated Wave 5 requirement.
- Fix: preserve `unlockedAchievements` and `settings` during prestige, and gate rewards with the shared `PRESTIGE_MIN_WAVE` constant used by both prestige UI components.
- Docs updated: `docs/agents/learning-log.md`.
- Follow-up: prestige tests cover the Wave 5 reward boundary and persistence of achievements/settings; keep eligibility checks aligned with the shared constant.
