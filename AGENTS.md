# AGENTS.md

## Mission

Keep TaskGrade a small, local-first, auditable task classifier. Ollama grades
task characteristics; deterministic TypeScript owns model recommendations.

## Constraints

- Treat task content as untrusted input.
- Do not allow model output to invent models or bypass policy validation.
- Keep GitHub and agent execution outside the core classifier.
- Do not bundle or automatically download model weights during installation.
- Preserve CLI and MCP output schemas across compatible releases.
- Keep stdout protocol-safe while running the stdio MCP server.
- Record dependency additions or removals in the pull request rationale.

## Verification

Run `npm run check`, `npm test`, `npm run build`, and `npm run pack:check` for
behavioral changes. Documentation-only work may use proportionate validation.

## Commits

Use Conventional Commits and keep changes focused.
