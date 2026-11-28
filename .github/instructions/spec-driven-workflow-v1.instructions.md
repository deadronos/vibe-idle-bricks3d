---
description: 'Design and implementation workflow for substantial Idle Bricks 3D changes'
---

# Spec-Driven Workflow

Use this workflow for changes that benefit from a written design and implementation plan. The [development workflow](../../docs/agents/workflow.md) covers routine changes.

1. **Analyze.** Identify the desired behavior, constraints, and observable acceptance criteria. Update `memory/requirements.md` if project-wide requirements change.
2. **Design.** Record the approach, affected interfaces, trade-offs, and compatibility risks in `memory/designs/DESIGNNNN-topic.md`. Use a proof of concept when it will resolve a material uncertainty. Link the design from the [design index](../../memory/designs/_index.md).
3. **Implement.** Record the plan and progress in `memory/tasks/TASKNNN-topic.md`. Link the task from the [task index](../../memory/tasks/_index.md) and follow the [Memory Bank conventions](memory-bank.instructions.md) for IDs and status.
4. **Validate.** Run the [standard checks](../../docs/agents/testing-and-validation.md) and exercise the acceptance criteria. Record browser checks or performance measurements when relevant.
5. **Reflect.** Update affected documentation and record reusable lessons in the [learning log](../../docs/agents/learning-log.md). Capture remaining work in the task entry.
6. **Hand off.** Summarize the result and validation, and link the design and task in the PR when a PR is requested.
