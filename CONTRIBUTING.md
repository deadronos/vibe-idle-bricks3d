# Contributing

Follow the [development workflow](docs/agents/workflow.md) and [validation checklist](docs/agents/testing-and-validation.md) before opening a pull request.

## Rapier changes

Rapier is enabled by default. Run `pnpm run test:rapier-smoke` when changing its initialization or defaults. The [GitHub Actions job](.github/workflows/rapier-init-smoke.yml) runs the same smoke test. It checks WASM initialization and steps a world when creation succeeds. It also accepts the expected `Failed to create Rapier World` error, so verify world creation separately when changing that path.

For local diagnosis, `RAPIER=false pnpm run test:rapier-smoke` bypasses the Rapier checks in the smoke test.
