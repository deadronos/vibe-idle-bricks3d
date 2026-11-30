# Testing and Validation

Install dependencies with `pnpm install`. CI uses `pnpm install --frozen-lockfile`.

## Validation commands

| Command                 | Purpose                                                                  |
| ----------------------- | ------------------------------------------------------------------------ |
| `pnpm run lint`         | Check lint rules with Oxlint                                             |
| `pnpm run typecheck`    | Check TypeScript types                                                   |
| `pnpm run test:run`     | Run the full Vitest suite once                                           |
| `pnpm run build`        | Build the production app                                                 |
| `pnpm run format:check` | Check formatting with Oxfmt. Pass changed file paths to focus the check. |

Before editing, run lint, typecheck, and the full suite for a baseline. After editing, run `pnpm run format <changed-file> ...` and `pnpm run lint:fix`, review the diff, then run the checks above. See [package.json](../../package.json) for all scripts and the [Oxfmt configuration](../../.oxfmtrc.json) for formatting rules.

## Test placement and tools

- Put new unit and integration tests under `src/test/`. Use Vitest and React Testing Library as appropriate.
- Vitest also discovers the existing tests under `tests/e2e/`. Those tests exercise helpers and components through Vitest.
- Run a single file with `pnpm run test:run -- src/test/<file>.test.ts`. Use `pnpm run test:watch` for watch mode and `pnpm run test:rapier-smoke` for the Rapier smoke check.
- When verifying an actual browser interaction, use the available browser tooling. See [CONTRIBUTING.md](../../CONTRIBUTING.md) for Rapier smoke coverage and its limits.

Add focused tests for new gameplay, store, physics, and collision behavior, and for regressions. Assert observable behavior and isolate store or runtime state between tests.

When adding or changing a persisted field, update `isDefaultPersisted` coverage so settings-only, progression-only, prestige-only, and fully default saves remain distinguishable.
