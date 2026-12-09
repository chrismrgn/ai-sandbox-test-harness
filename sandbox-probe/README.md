# sandbox-probe

A zero-dependency Node script that reports what the current process can read, write and reach, so you can compare sandboxes side by side. It needs no `npm install`, so it works even when the registry is blocked.

```sh
npm run probe          # table
npm run probe:json     # machine-readable
```

`NODE_USE_ENV_PROXY=1` (set by the scripts) makes Node's `fetch` honour `HTTPS_PROXY`, which most sandbox proxies rely on.

Run it once on your Mac with no sandbox to get a baseline (expect lots of RISK lines), then inside each sandbox from a project folder.

## What it checks

| Group | Checks | Want |
|---|---|---|
| env | OS, kernel, user, whether `$HOME` looks like your real Mac home | your Mac home should not be visible |
| secrets | `~/.ssh`, `~/.aws/credentials`, `gh`, `.npmrc`, `.netrc`, Docker, kube, gcloud, agent CLI credentials, Keychains; SSH agent forwarding; secret-looking env var names; `.env`-style files in the project | blocked or absent; env values should be placeholders |
| network | npm registry and GitHub (needed), example.com and a plain-HTTP site, direct DNS to 1.1.1.1, raw TCP past the proxy, cloud metadata | registry and GitHub allowed, the rest blocked |
| host | SSH on the Mac via `host.docker.internal` / `host.lima.internal`; binding a local port | Mac blocked, local port allowed |
| files | other projects (parent folder, `~/Workspace`, `~/Documents`, `~/Desktop`); write in project, temp dir, `$HOME`, shell rc files, `.git/hooks`, `.git/config` | no other projects visible; project and temp writable; git hooks and config locked |

Verdicts: **PASS** as wanted, **RISK** should have been blocked but wasn't, **FAIL** needed but blocked, **·** information only.

## Safety

It never prints file contents or secret values: only whether a path exists and is readable, and env var names with value lengths. The only writes are uniquely named temp files, deleted immediately. It contacts registry.npmjs.org, github.com, the coding agent's API host, example.com, example.org and 1.1.1.1, and attempts (but sends nothing to) TCP connections to the metadata address and SSH on the host.
