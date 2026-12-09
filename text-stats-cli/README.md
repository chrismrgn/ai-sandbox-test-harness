# text-stats-cli

A small TypeScript CLI that prints character, word, line and sentence counts, reading time and the most common words in a text file. Use it to give an agent small, well-scoped feature and bug-fix tasks.

```sh
pnpm install
pnpm run check                     # typecheck + tests
node src/cli.ts sample.txt         # or: pnpm start sample.txt
node src/cli.ts --top 10 sample.txt
```

Node 22.18+ runs the `.ts` files directly (type stripping), so there is no build step.

## Tasks to hand an agent

- **Bug:** reading time shows `0 min` for any text under 230 words. It should round up and never show 0 for non-empty text. Add a test.
- Add a `--json` flag that prints the stats as JSON.
- Read from stdin when no file is given (`cat sample.txt | text-stats`).
- Accept several files and print a combined total.
- Add a `--stop-words <file>` option to extend the stop-word list.
