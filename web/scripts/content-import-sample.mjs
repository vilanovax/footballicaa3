#!/usr/bin/env node
/**
 * Demo: import content-samples/classic.sample.json via admin session.
 * OTP 123456. Requires ADMIN_PHONES to include PHONE.
 *
 *   npm run content:import-sample
 *   DRY_RUN=1 npm run content:import-sample
 *   SAMPLE=career.sample.json npm run content:import-sample
 */

import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const PHONE = process.env.PHONE || "09120000000";
const OTP = process.env.OTP || "123456";
const DRY_RUN = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true";
const SAMPLE = process.env.SAMPLE || "classic.sample.json";

const jar = new Map();

function storeCookies(res) {
  const raw = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  const list = raw.length ? raw : [res.headers.get("set-cookie")].filter(Boolean);
  for (const line of list) {
    const part = String(line).split(";")[0];
    const eq = part.indexOf("=");
    if (eq > 0) jar.set(part.slice(0, eq), part.slice(eq + 1));
  }
}

function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function api(path, opts = {}) {
  const headers = {
    ...(opts.body ? { "Content-Type": "application/json" } : {}),
    ...(opts.headers || {}),
  };
  const cookie = cookieHeader();
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  storeCookies(res);
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { res, json };
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  const file = join(__dirname, "..", "content-samples", SAMPLE);
  const pack = JSON.parse(readFileSync(file, "utf8"));
  console.log(`content-import-sample → ${BASE}`);
  console.log(`file=${SAMPLE} dryRun=${DRY_RUN} phone=${PHONE}`);

  await api("/api/auth/request-otp", { method: "POST", body: { phone: PHONE } });
  const login = await api("/api/auth/verify-otp", {
    method: "POST",
    body: { phone: PHONE, otp: OTP },
  });
  assert(login.res.ok && login.json.ok, `login ${JSON.stringify(login.json)}`);

  const me = await api("/api/admin/me");
  assert(me.res.ok && me.json.ok, `admin? ${JSON.stringify(me.json)} — ADMIN_PHONES را چک کن`);

  const schema = await api("/api/admin/content/import");
  assert(schema.res.ok && schema.json.ok, JSON.stringify(schema.json));

  const body = { ...pack, dryRun: DRY_RUN };
  const { res, json } = await api(
    `/api/admin/content/import${DRY_RUN ? "?dryRun=1" : ""}`,
    { method: "POST", body },
  );
  assert(res.ok || json.totals, JSON.stringify(json));
  console.log("totals:", json.totals);
  if (json.errorSummary?.length) {
    console.log("errors:", json.errorSummary.slice(0, 5));
  }
  console.log(DRY_RUN ? "\nDRY-RUN ok" : "\nIMPORT ok");
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
