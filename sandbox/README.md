# Sandbox for this repo

Runs a coding agent in a Docker Sandboxes microVM, on a private clone of this repo, with only the network access this project needs.

## One-time setup per Mac

```sh
brew trust docker/tap && brew install docker/tap/sbx
sbx settings set ssh.agentForwardingEnabled false
sbx settings set telemetry.disabled true
sbx daemon restart
sbx policy reset --force && sbx policy init deny-all    # everything blocked unless a sandbox allows it
```

## Start

From the repo root:

```sh
sbx env run sandbox        # first run creates the sandbox (about 10 s), then starts the coding agent
```

On first use, log in with `/login` inside the agent. Your agent login is stored on your Mac; the sandbox only gets a placeholder.

## Get the agent's work back

```sh
git fetch sandbox-harness
git log -p main..sandbox-harness/<branch>     # review, then merge or push from your Mac
```

## What the sandbox gets

| | |
|---|---|
| Code | A private clone of this repo. Your working copy and its `.git` are read-only to the agent |
| Tools | Node 24.24.0 (checksum-verified) and pnpm 12.28.0, from `kit/kit.yaml` |
| Network | The agent's own API hosts and `registry.npmjs.org`. Everything else is blocked, including GitHub and the agent vendor's connector proxy |
| Resources | 4 CPUs, 8 GB memory |
| Ports | Sandbox port 3000 → `http://127.0.0.1:3000` on your Mac |

To allow another host for this sandbox only: `sbx policy allow network --sandbox harness <host>`. To see what was blocked: `sbx policy log harness`.

## Remove

```sh
sbx env rm sandbox
```

Changes to this folder change what every developer's sandbox can do, so they need review.
