# Usability Test Plan — Footballica Game (prototype)

**Product**: Footballica web prototype (`/prototype/*`)  
**Audience segment**: Casual Football Fan (رضا — see `.jez/audit-personas/casual-fan.md`)  
**Out of scope**: Admin panel  
**Date planned**: 2026-12-07  

---

## Objectives / decisions this test informs

1. Can a casual fan complete a first session (login → home → play a round) without help?
2. Can they claim daily value (check-in / mission reward) and trust the economy header?
3. Can they start a solo quiz and finish or exit cleanly?
4. Can they find missions, rankings, and profile without product jargon blocking them?
5. Where do they hesitate, backtrack, or abandon within a 10–20 minute night session?

## Research questions

1. Where does first-session activation fail or feel unclear?
2. Do reward actions (check-in, mission claim) feel confirmed and trusted?
3. Is mode selection (solo / duel / ranked) understandable in user language?
4. Does the in-match answer loop feel fair and recoverable after errors?
5. What language/labels conflict with how رضا talks about football quizzes?

## Methodology

| Item | Choice |
|------|--------|
| Mode | Moderated think-aloud (remote or in-person) |
| Device | Primary: mobile 390×844; secondary: desktop 1440 |
| Session length | ~45–60 min |
| Sample | 5–8 casual fans (Nielsen segment) |
| Protocol | Think-aloud; no leading; intervene only after ≥30s stuck |
| Pilot | 1 session before main batch |

### Data-availability note (this run)

Real recruited participants were **not** available in this session. Execution below is an **expert moderated walkthrough** as the locked persona (proxy P0), using the live prototype on `localhost:3000`. Findings from P0 are **directional**, not statistical. Re-run with 5–8 real participants before shipping decisions.

## Participants (recruit criteria)

**Include**
- Ages ~18–35, Iranian football interest
- Mobile-first evening usage of games/social apps
- Comfortable with OTP login (Telegram/Instagram level)
- Mix: never used Footballica + 1–2 returning if available

**Exclude**
- Team employees / friends who designed the UI
- Competitive quiz power-users as sole sample

## Tasks (summary)

See `usability-tasks-footballica-game.md` for full script.

| # | Goal-framed task | Success | Target time |
|---|------------------|---------|-------------|
| T1 | Enter with phone and get to the home screen | Land on home with identity visible | ≤3 min |
| T2 | Get today’s daily reward / check-in | Confirm reward applied | ≤2 min |
| T3 | Claim a mission reward if one is ready | Reward claimed + UI updates | ≤3 min |
| T4 | Play one solo quiz round | Answer ≥1 Q or clean exit | ≤8 min |
| T5 | Check standing / missions / profile | Reach intended screen without help | ≤4 min |

## Metrics

- Task success: complete / partial / fail
- Time on task
- Errors (wrong path, dead clicks, API/UI errors)
- SEQ 1–5 after each task
- Post-session: 1–2 sentence impression; SUS optional if time

## Facilitation outline

1. Opener + consent (2–3 min)  
2. Warm-up / football quiz habits (3 min)  
3. Tasks T1–T5 with post-task SEQ (35–40 min)  
4. Debrief (5–10 min)  

## Analysis plan

Issue inventory → cluster → severity (Critical / Major / Minor / Cosmetic) → recommendations with effort → prioritize by severity × frequency.

## Pilot checklist

- [ ] Prototype URL stable; OTP demo code works  
- [ ] Screen recording / note template ready  
- [ ] Tasks readable without product jargon  
- [ ] Mobile viewport set  
- [ ] Exit criteria for each task defined  
