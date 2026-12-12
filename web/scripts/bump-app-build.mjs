#!/usr/bin/env node
/**
 * Bump Footballica app build counter (display: 0.011, 0.012, …).
 * Invoked from npm prebuild and git pre-push.
 *
 * Env:
 *   BUMP_SKIP=1  — no-op (e.g. nested scripts)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (process.env.BUMP_SKIP === "1") {
  process.exit(0);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(root, "src/lib/app-build.json");

let data = { build: 0 };
try {
  data = JSON.parse(fs.readFileSync(file, "utf8"));
} catch {
  /* start fresh */
}

const prev = Math.max(0, Math.floor(Number(data.build) || 0));
const next = prev + 1;
const payload = {
  build: next,
  bumpedAt: new Date().toISOString(),
  reason: process.env.BUMP_REASON || "manual",
};

fs.writeFileSync(file, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

const label =
  next < 1000 ? `0.${String(next).padStart(3, "0")}` : `0.${next}`;

console.log(`[app-build] ${formatPrev(prev)} → ${label}`);

function formatPrev(n) {
  if (n <= 0) return "0.000";
  return n < 1000 ? `0.${String(n).padStart(3, "0")}` : `0.${n}`;
}
