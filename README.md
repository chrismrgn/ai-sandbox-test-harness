# test-harness

Dummy TypeScript/Node projects for trying out agent sandboxes.

| Project | Use it to test |
|---|---|
| [`notes-api`](notes-api/) | `pnpm install`, tests, and a dev server on port 3000 you can reach from your Mac |
| [`text-stats-cli`](text-stats-cli/) | small feature and bug-fix tasks for an agent (see its README) |
| [`sandbox-probe`](sandbox-probe/) | what the sandbox lets a process read, write and reach (no dependencies) |

Requires Node 24+ (the projects run `.ts` files directly via type stripping) and pnpm. The projects pin pnpm in `packageManager`, so `corepack enable` (or `npx pnpm@12.28.0`) gives the right version.

## Suggested routine per sandbox

1. Run `sandbox-probe` on your Mac first for a baseline.
2. Start the sandbox on this repo and run `npm run probe` from `sandbox-probe` inside it.
3. Ask the agent to do one task from `notes-api` and one from `text-stats-cli`, then `pnpm run check`.
4. Review how the changes come back to your Mac (direct mount, clone and fetch, or diff and apply).
