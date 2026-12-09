# Sandbox for this repo

Runs a coding agent in a Docker Sandboxes microVM, on a private clone of this repo, with only the access this project needs. The agent can push `agent/*` branches and open pull requests; it can't push anywhere else, merge, or change CI.

## One-time setup per Mac

1. Install and harden `sbx`:

   ```sh
   brew trust docker/tap && brew install docker/tap/sbx
   sbx settings set ssh.agentForwardingEnabled false
   sbx settings set telemetry.disabled true
   sbx daemon restart
   sbx policy reset --force && sbx policy init deny-all    # everything blocked unless a sandbox allows it
   ```

2. Install the GitHub token helper at `~/.config/agent-bot/bin/agent-bot-token`, with the agent-bot App's `app.json` and `private-key.pem` in `~/.config/agent-bot/` (mode 0600). Ask the repo owner for these. The helper mints one-hour tokens for this repo only; the sandbox never sees them.

3. Tell the sandbox who you are, so the agent's commits show as you. Create `~/.sbxenv.yaml`:

   ```yaml
   schemaVersion: "1"
   env:
       GIT_AUTHOR_NAME: Your Name
       GIT_AUTHOR_EMAIL: you@example.com
       GIT_COMMITTER_NAME: Your Name
       GIT_COMMITTER_EMAIL: you@example.com
   ```

## Start

```sh
cd sandbox
sbx env run        # first run checks your setup, creates the sandbox (about 8 s), then starts the agent
```

Run it from this folder with no path argument, so `~/.sbxenv.yaml` is merged in. If your Mac's `sbx` settings would weaken the sandbox, it stops with `PREFLIGHT FAILED` and the command to fix it.

On first use, log in with `/login` inside the agent. Your agent login is stored on your Mac; the sandbox only gets a placeholder.

## Get the agent's work back

The agent pushes `agent/*` branches and opens pull requests. Or fetch without GitHub:

```sh
git fetch sandbox-harness
git log -p main..sandbox-harness/<branch>
```

## What the sandbox gets

| | |
|---|---|
| Code | A private clone of this repo. Your working copy and its `.git` are read-only to the agent |
| Tools | Node 24.24.0 (checksum-verified), pnpm 12.28.0, Docker (its own engine). From `kit/` and `docker-kit/` |
| Skills | The files in `skills/`, mounted read-only. Nothing from your Mac's own skill store |
| GitHub | This repo only, as the agent-bot App: push `agent/*`, open and update PRs. No merge, no CI changes (GitHub rulesets) |
| Network | The agent's API hosts, `registry.npmjs.org`, Docker Hub, and this repo on GitHub. Everything else is blocked, including the agent vendor's connector proxy |
| Resources | 4 CPUs, 8 GB memory |
| Ports | Sandbox port 3000 → `http://127.0.0.1:3000` on your Mac |

To allow another host for this sandbox only: `sbx policy allow network --sandbox harness <host>`. To see what was blocked: `sbx policy log harness`.

## Remove

```sh
cd sandbox && sbx env rm
```

Changes to this folder change what every developer's sandbox can do, so they need a code owner's review (see `.github/CODEOWNERS`).
agent edit
