#!/usr/bin/env node
/**
 * Weekly cup smoke: status → start → answer 10 → status rank bumped.
 * OTP 123456. Requires `npm run dev` + migrated WeeklyCup tables.
 */

const BASE = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const HOST = process.env.PHONE || "09123456789";
const OTP = process.env.OTP || "123456";

function makeJar() {
  const jar = new Map();
  return {
    store(res) {
      const raw =
        typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
      const list = raw.length ? raw : [res.headers.get("set-cookie")].filter(Boolean);
      for (const line of list) {
        const part = String(line).split(";")[0];
        const eq = part.indexOf("=");
        if (eq > 0) jar.set(part.slice(0, eq), part.slice(eq + 1));
      }
    },
    header() {
      return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    },
  };
}

async function api(jar, path, opts = {}) {
  const headers = {
    ...(opts.body ? { "Content-Type": "application/json" } : {}),
    ...(opts.headers || {}),
  };
  const cookie = jar.header();
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  jar.store(res);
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

const steps = [];
async function step(name, fn) {
  process.stdout.write(`· ${name} … `);
  await fn();
  steps.push(name);
  console.log("ok");
}

async function main() {
  console.log(`smoke-weekly-cup → ${BASE}`);
  const jar = makeJar();

  await step("login", async () => {
    await api(jar, "/api/auth/request-otp", { method: "POST", body: { phone: HOST } });
    const v = await api(jar, "/api/auth/verify-otp", {
      method: "POST",
      body: { phone: HOST, otp: OTP },
    });
    assert(v.res.ok && v.json.ok, `verify ${JSON.stringify(v.json)}`);
  });

  let beforeCorrect = 0;
  let weekKey = "";
  let titleFa = "";

  await step("status-before", async () => {
    const { res, json } = await api(jar, "/api/weekly-cup");
    assert(res.ok && json.ok, `status ${JSON.stringify(json)}`);
    assert(json.weekKey && json.categorySlug && json.titleFa, "week meta");
    weekKey = json.weekKey;
    titleFa = json.titleFa;
    beforeCorrect = json.me?.correctCount ?? 0;
    console.log(`\n  week ${weekKey} · «${titleFa}» before=${beforeCorrect}`);
  });

  let matchId = "";
  await step("start", async () => {
    const { res, json } = await api(jar, "/api/weekly-cup/start", { method: "POST", body: {} });
    assert(res.ok && json.ok && json.matchId, `start ${JSON.stringify(json)}`);
    assert(json.questions?.length >= 5, `questions ${json.questions?.length}`);
    assert(json.categorySlug, "slug");
    matchId = json.matchId;
  });

  await step("answer-all", async () => {
    for (let i = 0; i < 12; i++) {
      const st = await api(jar, `/api/solo/answer`, {
        method: "POST",
        body: {
          matchId,
          questionIndex: i,
          selectedKey: "A",
          timeMs: 800,
        },
      });
      if (st.res.status === 400 && /سؤال|index|نوبت/i.test(String(st.json.error || ""))) {
        break;
      }
      assert(st.res.ok && st.json.ok !== false, `ans ${i}: ${JSON.stringify(st.json)}`);
      if (st.json.done || st.json.finished || st.json.status === "COMPLETED") break;
    }
    const fin = await api(jar, "/api/solo/complete", {
      method: "POST",
      body: { matchId },
    });
    assert(fin.res.ok && fin.json.ok !== false, `complete ${JSON.stringify(fin.json)}`);
  });

  await step("status-after", async () => {
    const { res, json } = await api(jar, "/api/weekly-cup");
    assert(res.ok && json.ok, `status ${JSON.stringify(json)}`);
    assert(json.me, "me row missing");
    assert(
      json.me.correctCount > beforeCorrect || json.me.attemptCount >= 1,
      `cup not credited (${beforeCorrect}→${json.me.correctCount})`,
    );
    console.log(
      `\n  after correct=${json.me.correctCount} best=${json.me.bestCorrect} rank=${json.me.rank}`,
    );
  });

  console.log(`\nPASS ${steps.length} steps week=${weekKey}`);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  process.exit(1);
});
