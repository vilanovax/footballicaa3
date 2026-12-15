#!/usr/bin/env python3
"""Browser smoke crawl for Footballica prototype pages + arena modes."""

from __future__ import annotations

import json
import os
import re
import subprocess
import time
from pathlib import Path

SESSION = os.environ.get("AGENT_BROWSER_SESSION", "footballica-smoke-6582798e4781")
BASE = "http://localhost:3000"
OUT = Path(__file__).resolve().parent
SHOTS = OUT / "screenshots"
NOTES = OUT / "smoke-notes.jsonl"
REPORT = OUT / "smoke-report.md"

PATH_BIN = "/Users/rum/.nvm/versions/node/v24.14.0/bin:/usr/bin:/bin:/usr/sbin:/sbin:/usr/local/bin:/opt/homebrew/bin"

PAGES = [
    "/prototype/home2",
    "/prototype/home",
    "/prototype/play",
    "/prototype/play2",
    "/prototype/solo",
    "/prototype/clubs",
    "/prototype/shop",
    "/prototype/missions2",
    "/prototype/missions",
    "/prototype/profile",
    "/prototype/profile2",
    "/prototype/rankings",
    "/prototype/rankings2",
    "/prototype/roadmap",
    "/prototype/weekly-cup",
    "/prototype/mystery",
    "/prototype/onboarding",
    "/prototype/waiting",
    "/prototype/result",
    "/prototype/arena",
]

MODES = [
    "solo",
    "speed",
    "survival",
    "streak",
    "career",
    "higher",
    "missing",
    "kit",
    "logo",
    "silhouette",
    "stadium",
    "penalty",
    "marathon",
    "practice",
    "friendly",
    "ranked",
    "tactical",
    "category-rival",
    "higher-duel",
    "tactical-ranked",
]


def ab(*args: str, timeout: int = 60) -> str:
    cmd = ["agent-browser", "--session", SESSION, *args]
    env = os.environ.copy()
    env["PATH"] = PATH_BIN + ":" + env.get("PATH", "")
    try:
        p = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
            env=env,
        )
        out = (p.stdout or "") + (("\n" + p.stderr) if p.stderr else "")
        return out.strip()
    except subprocess.TimeoutExpired:
        return "TIMEOUT"
    except Exception as e:  # noqa: BLE001
        return f"ERR:{e}"


def slug(path: str) -> str:
    return re.sub(r"[^a-zA-Z0-9]+", "-", path.strip("/")).strip("-") or "root"


def note(row: dict) -> None:
    with NOTES.open("a", encoding="utf-8") as f:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")


def visit(path: str, kind: str) -> dict:
    url = BASE + path
    print(f"→ {kind} {path}", flush=True)
    ab("open", url)
    ab("wait", "--load", "networkidle")
    time.sleep(0.7)
    final = ab("get", "url")
    title = ab("get", "title")
    shot = SHOTS / f"{kind}-{slug(path)}.png"
    ab("screenshot", str(shot))
    errs = ab("errors")
    cons = ab("console")
    snap = ab("snapshot", "-i")
    # Truncate noisy blobs
    row = {
        "kind": kind,
        "path": path,
        "finalUrl": final,
        "title": title,
        "errors": errs[:3000],
        "console": cons[:3000],
        "snapshotHead": "\n".join(snap.splitlines()[:45]),
        "screenshot": str(shot.name),
    }
    note(row)
    return row


def analyze(rows: list[dict]) -> list[dict]:
    findings: list[dict] = []
    for r in rows:
        path = r["path"]
        final = r.get("finalUrl") or ""
        errs = r.get("errors") or ""
        cons = r.get("console") or ""
        snap = r.get("snapshotHead") or ""
        title = r.get("title") or ""

        # Redirect surprises
        if r["kind"] == "page" and path not in final and "localhost:3000" in final:
            # expected redirects
            expected = {
                "/prototype/missions": "/prototype/missions2",
                "/prototype/onboarding": "/prototype/home2",  # already onboarded
                "/prototype/waiting": "/prototype/",  # often bounces without matchId
                "/prototype/result": "/prototype/",
                "/prototype/arena": "/prototype/",
            }
            ok = False
            for src, dst in expected.items():
                if path == src and dst in final:
                    ok = True
            if path == final.replace("http://localhost:3000", "") or path in final:
                ok = True
            if not ok and path.replace("/prototype/", "") not in final:
                findings.append(
                    {
                        "sev": "note",
                        "area": path,
                        "title": "Redirect / landing differs from requested path",
                        "detail": f"requested {path} → landed {final}",
                    }
                )

        if "TIMEOUT" in errs or errs.startswith("ERR:"):
            findings.append(
                {
                    "sev": "high",
                    "area": path,
                    "title": "Browser tool error while probing page",
                    "detail": errs[:400],
                }
            )

        # Real console page errors (filter empty/ok noise)
        low = (errs + "\n" + cons).lower()
        if any(
            x in low
            for x in (
                "typeerror",
                "referenceerror",
                "syntaxerror",
                "uncaught",
                "hydration",
                "failed to fetch",
                "500",
                "application error",
            )
        ):
            findings.append(
                {
                    "sev": "high",
                    "area": path,
                    "title": "Console/runtime error signal",
                    "detail": (errs or cons)[:600],
                }
            )

        # Arena mode load signals
        if r["kind"] == "mode":
            bad_signals = [
                "استخر کافی نیست",
                "اتصال برقرار نشد",
                "بانک سؤال",
                "خطا",
                "ناموفق",
                "وارد شو",
                "Application error",
            ]
            good_signals = [
                "سؤال",
                "ثانیه",
                "گزینه",
                "تایمر",
                "گزارش",
                "خروج",
                "حریف",
                "کد دعوت",
                "منتظر",
                "شروع",
                "دسته",
                "خان",
            ]
            if any(b in snap for b in bad_signals) and not any(
                g in snap for g in ("گزینه", "button")
            ):
                findings.append(
                    {
                        "sev": "med",
                        "area": path,
                        "title": "Mode entry shows error / empty bank signal",
                        "detail": snap[:700],
                    }
                )
            elif "mode=" in path and "/login" in final:
                findings.append(
                    {
                        "sev": "high",
                        "area": path,
                        "title": "Mode redirected to login (session lost)",
                        "detail": final,
                    }
                )
            elif not any(g in snap for g in good_signals) and "heading" in snap:
                findings.append(
                    {
                        "sev": "note",
                        "area": path,
                        "title": "Mode UI thin / unclear after open",
                        "detail": snap[:700],
                    }
                )

        # Demo / English leftovers
        if any(x in snap for x in ("demoPlayer", "@player", "username", "Gold II", "Fan Favorite")):
            findings.append(
                {
                    "sev": "med",
                    "area": path,
                    "title": "Possible demo/English leftover in UI text",
                    "detail": snap[:500],
                }
            )

        if "404" in title or "Not Found" in snap:
            findings.append(
                {
                    "sev": "high",
                    "area": path,
                    "title": "404 / Not Found",
                    "detail": f"{title} | {final}",
                }
            )

    return findings


def write_report(rows: list[dict], findings: list[dict]) -> None:
    lines = [
        "# Footballica smoke report — build 0.023",
        "",
        f"- Session: `{SESSION}`",
        f"- Pages probed: {sum(1 for r in rows if r['kind']=='page')}",
        f"- Modes probed: {sum(1 for r in rows if r['kind']=='mode')}",
        f"- Findings: {len(findings)}",
        "",
        "## Findings",
        "",
    ]
    if not findings:
        lines.append("_No automated findings flagged._")
    else:
        for i, f in enumerate(findings, 1):
            lines.append(f"### {i}. [{f['sev']}] {f['title']}")
            lines.append(f"- Area: `{f['area']}`")
            lines.append(f"- Detail:\n```\n{f['detail']}\n```")
            lines.append("")

    lines += ["## Page matrix", ""]
    lines.append("| Path | Final URL | Notes |")
    lines.append("|---|---|---|")
    for r in rows:
        if r["kind"] != "page":
            continue
        flag = ""
        if any(f["area"] == r["path"] for f in findings):
            flag = "⚠"
        lines.append(f"| `{r['path']}` | `{r['finalUrl']}` | {flag} |")

    lines += ["", "## Mode matrix", ""]
    lines.append("| Mode URL | Final URL | Snapshot cue |")
    lines.append("|---|---|---|")
    for r in rows:
        if r["kind"] != "mode":
            continue
        cue = " / ".join(
            [
                t
                for t in ("سؤال", "گزینه", "حریف", "کد", "خطا", "استخر", "منتظر", "دسته")
                if t in (r.get("snapshotHead") or "")
            ]
        ) or "—"
        lines.append(f"| `{r['path']}` | `{r['finalUrl']}` | {cue} |")

    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    SHOTS.mkdir(parents=True, exist_ok=True)
    if NOTES.exists():
        NOTES.unlink()

    rows: list[dict] = []
    for path in PAGES:
        rows.append(visit(path, "page"))

    for mode in MODES:
        path = f"/prototype/arena?mode={mode}"
        rows.append(visit(path, "mode"))

    # Clubs entry
    rows.append(visit("/prototype/clubs", "page"))

    findings = analyze(rows)
    write_report(rows, findings)
    print(f"Wrote {NOTES} and {REPORT} with {len(findings)} findings", flush=True)


if __name__ == "__main__":
    main()
