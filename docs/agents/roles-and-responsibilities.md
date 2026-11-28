# Roles and Responsibilities

Use these roles when a task calls for coordinated planning, implementation, and review. See the [Conductor preset](../../.github/agents/Conductor.agent.md) for the opt-in staged workflow.

## Conductor

- Break work into component-level tasks.
- Consider 3D performance implications.
- Coordinate store and component updates.

## Planning

- Review `src/store/gameStore.ts` and its slices for state structure.
- Check component props and types.
- Understand ball physics before changing simulation behavior.

## Implementation

- Follow React Three Fiber patterns.
- Use Zustand conventions from the existing store.
- Keep TypeScript strict and define types at component and store boundaries.
- Avoid unnecessary render churn.

## Code review

- Check TypeScript strictness.
- Verify game logic correctness.
- Watch for 3D performance regressions.
- Validate state management patterns.
