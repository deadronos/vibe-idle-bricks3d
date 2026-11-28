# GitHub Copilot Instructions for Idle Bricks 3D

Follow [AGENTS.md](../AGENTS.md) and the linked [agent docs index](../docs/agents/_index.md). Use the [validation guide](../docs/agents/testing-and-validation.md) for commands and test placement.

Use focused Zustand selectors for derived state. Keep React Three Fiber frame updates out of React state where practical to limit re-renders. Follow the [project context](../docs/agents/project-context.md) to find the active renderer and physics paths.

Choose a custom agent, prompt, or skill when its scope matches the task. Use the [spec-driven workflow](instructions/spec-driven-workflow-v1.instructions.md) for substantial changes that need a documented design and plan.
