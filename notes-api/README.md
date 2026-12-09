# notes-api

A tiny in-memory notes HTTP API (Node built-in `http`, no framework). Use it to check that an agent sandbox can install packages with pnpm, run tests and serve a dev server you can reach from your Mac.

```sh
pnpm install
pnpm run check       # typecheck + tests
pnpm dev             # http://localhost:3000 (PORT to override)
curl localhost:3000/health
```

Node 22.18+ runs the `.ts` files directly (type stripping), so there is no build step.

## Endpoints

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | `{ "status": "ok" }` |
| GET | `/notes` | list, oldest first |
| POST | `/notes` | `{ "title": string, "body"?: string }` |
| GET | `/notes/:id` | 404 if missing |
| DELETE | `/notes/:id` | 204, or 404 if missing |

## Tasks to hand an agent

- Add `PATCH /notes/:id` to update a title or body, with tests.
- Add `?q=` search on `GET /notes` (title and body, case-insensitive).
- Persist notes to a JSON file in `./data/`, behind a `NOTES_FILE` env var.
- Add express or fastify and port the routes (exercises a bigger `pnpm install`).
