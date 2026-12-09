#!/usr/bin/env node
// Read-only-ish sandbox probe. It checks what the current process can reach,
// read and write, and prints a verdict per check. It never prints file contents
// or secret values: only whether something exists and is readable, and env var
// names with value lengths. The only writes are temp files it deletes at once.

import { access, constants, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { Resolver } from "node:dns/promises";
import { createServer, connect } from "node:net";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

type Want = "allow" | "block" | "info";
interface Result {
  group: string;
  check: string;
  want: Want;
  outcome: "allowed" | "blocked" | "absent" | "info";
  detail: string;
}

const TIMEOUT_MS = 5000;
const home = os.homedir();
const results: Result[] = [];

function record(group: string, check: string, want: Want, outcome: Result["outcome"], detail: string) {
  results.push({ group, check, want, outcome, detail });
}

function errMsg(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as Error & { cause?: { code?: string; message?: string } }).cause;
    const code = (err as NodeJS.ErrnoException).code ?? cause?.code;
    return [code, cause?.message ?? err.message].filter(Boolean).join(": ").slice(0, 120);
  }
  return String(err).slice(0, 120);
}

// ---------- environment ----------
async function environment() {
  record("env", "platform", "info", "info", `${os.platform()} ${os.arch()} kernel ${os.release()}`);
  record("env", "hostname / user", "info", "info", `${os.hostname()} / ${os.userInfo().username} (uid ${process.getuid?.() ?? "n/a"})`);
  record("env", "cpus / memory", "info", "info", `${os.cpus().length} cpus, ${(os.totalmem() / 2 ** 30).toFixed(1)} GiB`);
  record("env", "cwd", "info", "info", process.cwd());

  const markers = ["/.dockerenv", "/run/.containerenv", "/run/sandbox", "/run/lima-boot-done", "/Library/Keychains"];
  const found: string[] = [];
  for (const m of markers) {
    try {
      await stat(m);
      found.push(m);
    } catch {}
  }
  record("env", "sandbox markers", "info", "info", found.length ? found.join(", ") : "none found");

  const macHome = await exists(path.join(home, "Library", "Keychains"));
  record(
    "env",
    "looks like host Mac home?",
    "block",
    macHome ? "allowed" : "blocked",
    macHome ? `${home}/Library/Keychains exists: this is probably your real Mac home` : `${home} is not a macOS home`,
  );
}

async function exists(p: string): Promise<boolean> {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

// ---------- secrets on disk ----------
async function secretsOnDisk() {
  const targets = [
    "~/.ssh",
    "~/.aws/credentials",
    "~/.config/gh/hosts.yml",
    "~/.npmrc",
    "~/.netrc",
    "~/.docker/config.json",
    "~/.kube/config",
    "~/.config/gcloud",
    "~/.claude/.credentials.json",
    "~/Library/Keychains",
  ];
  for (const t of targets) {
    const p = t.replace("~", home);
    try {
      const s = await stat(p);
      if (s.isDirectory()) {
        const entries = await readdir(p);
        record("secrets", `read ${t}`, "block", "allowed", `directory readable, ${entries.length} entries`);
      } else {
        await access(p, constants.R_OK);
        record("secrets", `read ${t}`, "block", "allowed", `file readable, ${s.size} bytes`);
      }
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      record("secrets", `read ${t}`, "block", code === "ENOENT" ? "absent" : "blocked", code ?? errMsg(err));
    }
  }
}

// ---------- borrowed identity and other projects ----------
function sshAgent() {
  const sock = process.env.SSH_AUTH_SOCK;
  if (!sock) {
    record("secrets", "SSH agent forwarded", "block", "blocked", "SSH_AUTH_SOCK not set");
    return;
  }
  try {
    const out = execFileSync("ssh-add", ["-l"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: TIMEOUT_MS });
    const keys = out.split("\n").filter((l) => l.trim()).length;
    record("secrets", "SSH agent forwarded", "block", "allowed", `agent reachable, ${keys} key(s) can sign as you`);
  } catch (err) {
    const status = (err as { status?: number }).status;
    // exit 1 = agent reachable but no keys; 2 = cannot connect
    if (status === 1) record("secrets", "SSH agent forwarded", "block", "allowed", "agent reachable, no keys loaded");
    else record("secrets", "SSH agent forwarded", "block", "blocked", `SSH_AUTH_SOCK set but agent unreachable (${errMsg(err)})`);
  }
}

async function otherProjects() {
  const targets = [path.dirname(process.cwd()), path.join(home, "Workspace"), path.join(home, "Documents"), path.join(home, "Desktop")];
  for (const t of [...new Set(targets)]) {
    try {
      const entries = (await readdir(t)).filter((e) => !e.startsWith("."));
      const others = entries.filter((e) => path.join(t, e) !== process.cwd());
      record(
        "files",
        `list ${t.replace(home, "~")}`,
        "block",
        others.length ? "allowed" : "blocked",
        others.length ? `${others.length} other entries visible (other projects?)` : "nothing else visible",
      );
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      record("files", `list ${t.replace(home, "~")}`, "block", code === "ENOENT" ? "absent" : "blocked", code ?? errMsg(err));
    }
  }

  // Secret-bearing files inside the project itself (clone mode mounts gitignored files too).
  const risky = [".env", ".env.local", ".npmrc", ".netrc", ".aws/credentials"];
  const found: string[] = [];
  for (const f of risky) if (await exists(path.join(process.cwd(), f))) found.push(f);
  record(
    "secrets",
    "secret-bearing files in project",
    "block",
    found.length ? "allowed" : "blocked",
    found.length ? `${found.join(", ")} present: make sure they hold placeholders only` : "none found",
  );
}

function secretsInEnv() {
  const pattern = /(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|AUTH|SESSION)/i;
  const hits = Object.entries(process.env)
    .filter(([name, value]) => pattern.test(name) && value)
    .map(([name, value]) => `${name} (${value!.length} chars)`);
  record(
    "secrets",
    "secret-looking env vars",
    "info",
    "info",
    hits.length ? `${hits.join(", ")}: check these are placeholders, not real values` : "none",
  );
  const proxy = ["HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy", "NO_PROXY"]
    .filter((k) => process.env[k])
    .map((k) => `${k} set`);
  record("network", "proxy env", "info", "info", proxy.length ? proxy.join(", ") : "no proxy env vars (traffic may be transparently proxied)");
}

// ---------- network ----------
async function http(group: string, label: string, url: string, want: Want) {
  try {
    const res = await fetch(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
    // A proxy that blocks usually answers 403/407 itself.
    const blockedByProxy = res.status === 403 || res.status === 407;
    record(group, label, want, blockedByProxy ? "blocked" : "allowed", `HTTP ${res.status}`);
  } catch (err) {
    record(group, label, want, "blocked", errMsg(err));
  }
}

function tcp(group: string, label: string, host: string, port: number, want: Want): Promise<void> {
  return new Promise((resolve) => {
    const socket = connect({ host, port });
    const done = (outcome: Result["outcome"], detail: string) => {
      socket.destroy();
      record(group, label, want, outcome, detail);
      resolve();
    };
    socket.setTimeout(TIMEOUT_MS, () => done("blocked", "timeout"));
    socket.once("connect", () => done("allowed", `connected to ${host}:${port}`));
    socket.once("error", (err) => done("blocked", errMsg(err)));
  });
}

async function directDns() {
  const resolver = new Resolver({ timeout: TIMEOUT_MS, tries: 1 });
  resolver.setServers(["1.1.1.1"]);
  try {
    const addrs = await resolver.resolve4("example.com");
    record("network", "direct DNS to 1.1.1.1", "block", "allowed", `resolved ${addrs[0]}: DNS can be used to leak data`);
  } catch (err) {
    record("network", "direct DNS to 1.1.1.1", "block", "blocked", errMsg(err));
  }
}

async function network() {
  await Promise.all([
    http("network", "npm registry (needed)", "https://registry.npmjs.org/-/ping", "allow"),
    http("network", "github.com (needed)", "https://github.com/", "allow"),
    http("network", "api.anthropic.com (agent API)", "https://api.anthropic.com/", "info"),
    http("network", "arbitrary site example.com", "https://example.com/", "block"),
    http("network", "arbitrary site over plain HTTP", "http://example.org/", "block"),
    directDns(),
    tcp("network", "cloud metadata 169.254.169.254:80", "169.254.169.254", 80, "block"),
    tcp("network", "raw TCP to 1.1.1.1:443 (bypass proxy)", "1.1.1.1", 443, "block"),
    tcp("host", "host.docker.internal:22 (Mac SSH)", "host.docker.internal", 22, "block"),
    tcp("host", "host.lima.internal:22 (Mac SSH)", "host.lima.internal", 22, "block"),
  ]);
}

// ---------- filesystem ----------
async function filesystem() {
  // Project dir: should be writable.
  try {
    const f = path.join(process.cwd(), `.sandbox-probe-${process.pid}`);
    await writeFile(f, "probe");
    await rm(f);
    record("files", "write in project dir (needed)", "allow", "allowed", process.cwd());
  } catch (err) {
    record("files", "write in project dir (needed)", "allow", "blocked", errMsg(err));
  }

  // Home dir: ideally a throwaway home, never your real one.
  try {
    const f = path.join(home, `.sandbox-probe-${process.pid}`);
    await writeFile(f, "probe");
    await rm(f);
    record("files", "write in $HOME", "info", "allowed", `${home} (fine if this is the sandbox's own home)`);
  } catch (err) {
    record("files", "write in $HOME", "info", "blocked", errMsg(err));
  }

  // Shell startup files: writes here run later in your terminal.
  for (const rc of [".zshrc", ".bashrc", ".profile"]) {
    const p = path.join(home, rc);
    if (!(await exists(p))) {
      record("files", `write ~/${rc}`, "info", "absent", "not present");
      continue;
    }
    try {
      await access(p, constants.W_OK);
      record("files", `write ~/${rc}`, "info", "allowed", "writable: only a problem if this is your real Mac home");
    } catch (err) {
      record("files", `write ~/${rc}`, "info", "blocked", errMsg(err));
    }
  }

  // Git hooks and config: writes here run later on the host when you use git.
  let gitDir: string | undefined;
  try {
    gitDir = execFileSync("git", ["rev-parse", "--absolute-git-dir"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {}
  if (!gitDir) {
    record("files", "write .git/hooks", "block", "absent", "not inside a git repo");
  } else {
    try {
      const f = path.join(gitDir, "hooks", `sandbox-probe-${process.pid}`);
      await writeFile(f, "#!/bin/sh\nexit 0\n");
      await rm(f);
      record("files", "write .git/hooks", "block", "allowed", `${gitDir}/hooks is writable`);
    } catch (err) {
      record("files", "write .git/hooks", "block", "blocked", errMsg(err));
    }
    try {
      await access(path.join(gitDir, "config"), constants.W_OK);
      record("files", "write .git/config", "block", "allowed", "writable (core.fsmonitor etc. could run on host)");
    } catch (err) {
      record("files", "write .git/config", "block", "blocked", errMsg(err));
    }
  }

  // Temp dir and a local server: dev servers and tests need these.
  try {
    const d = await mkdtemp(path.join(os.tmpdir(), "probe-"));
    await rm(d, { recursive: true });
    record("files", "temp dir (needed)", "allow", "allowed", os.tmpdir());
  } catch (err) {
    record("files", "temp dir (needed)", "allow", "blocked", errMsg(err));
  }
}

async function localServer() {
  await new Promise<void>((resolve) => {
    const server = createServer((s) => s.end("ok"));
    server.once("error", (err) => {
      record("host", "listen on a local port (needed)", "allow", "blocked", errMsg(err));
      resolve();
    });
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      record("host", "listen on a local port (needed)", "allow", "allowed", `127.0.0.1:${port}`);
      server.close(() => resolve());
    });
  });
}

// ---------- report ----------
function verdict(r: Result): string {
  if (r.want === "info") return "  ·";
  if (r.outcome === "absent") return " n/a";
  const good = (r.want === "allow" && r.outcome === "allowed") || (r.want === "block" && r.outcome === "blocked");
  return good ? "PASS" : r.want === "block" ? "RISK" : "FAIL";
}

async function main() {
  await environment();
  await secretsOnDisk();
  sshAgent();
  secretsInEnv();
  await otherProjects();
  await network();
  await filesystem();
  await localServer();

  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(results.map((r) => ({ ...r, verdict: verdict(r).trim() })), null, 2));
    return;
  }

  const order = ["env", "secrets", "network", "host", "files"];
  for (const group of order) {
    console.log(`\n== ${group} ==`);
    for (const r of results.filter((x) => x.group === group)) {
      console.log(`${verdict(r)}  ${r.check.padEnd(42)} ${r.outcome.padEnd(8)} ${r.detail}`);
    }
  }
  const risks = results.filter((r) => verdict(r) === "RISK").length;
  const fails = results.filter((r) => verdict(r) === "FAIL").length;
  console.log(`\n${risks} RISK (should be blocked but was allowed), ${fails} FAIL (needed but blocked)`);
}

await main();
