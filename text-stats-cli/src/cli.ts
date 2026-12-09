#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { analyze, formatStats } from "./stats.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    top: { type: "string", short: "n", default: "5" },
    help: { type: "boolean", short: "h", default: false },
  },
});

if (values.help || positionals.length !== 1) {
  console.log("usage: text-stats [--top N] <file>");
  process.exit(values.help ? 0 : 1);
}

const topN = Number.parseInt(values.top, 10);
if (!Number.isInteger(topN) || topN < 0) {
  console.error(`invalid --top value: ${values.top}`);
  process.exit(1);
}

const text = await readFile(positionals[0]!, "utf8");
console.log(formatStats(analyze(text, topN)));
