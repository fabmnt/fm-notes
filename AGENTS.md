# Agent instructions

## Convex

This project uses [Convex](https://convex.dev) as its backend, in `packages/backend`.

When working on Convex code (`packages/backend/convex/`), **always read
`packages/backend/convex/_generated/ai/guidelines.md` first** for important
guidelines on how to correctly use Convex APIs and patterns. The file contains
rules that override what you may have learned about Convex from training data.

Convex agent skills live in `.agents/skills/` (`.claude/skills/` links to them).
Update them from the repo root with `npx skills update`. Refresh the guidelines
file with `npx convex ai-files update` from `packages/backend`; that command
also recreates `AGENTS.md` and `CLAUDE.md` inside `packages/backend`, so delete
those two files afterwards.
