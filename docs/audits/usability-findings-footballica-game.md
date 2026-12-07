# Usability Test: Footballica Game (prototype)

## Summary

Moderated think-aloud protocol was prepared for the casual-fan segment (رضا) against `/prototype/*` on `localhost:3000` (390×844). **Real recruited participants were unavailable**; this report’s observed evidence comes from **one expert moderated walkthrough as proxy P0** (same persona lock as the UX audit). Treat frequencies as directional, not statistical.

Headline: first-session login and a solo answer loop completed successfully. Friction concentrates on (1) hydration/dev overlay noise, (2) active-duel CTA crowding out “quick solo tonight,” (3) English/product jargon on mode pickers, and (4) opaque economy icons that undermine reward trust.

Top 3 priorities: kill hydration overlay in player builds · demote/queue active duel so solo remains one clear path · label currencies + replace Elo/Vision/Kit English chips with Persian user language.

## Method

| Item | Value |
|------|--------|
| Plan | `docs/audits/usability-test-plan-footballica-game.md` |
| Script | `docs/audits/usability-tasks-footballica-game.md` |
| Mode | Moderated think-aloud (planned); **executed as expert proxy P0** |
| Audience | Casual Football Fan |
| Date | 2026-12-07 |
| Device | 390×844 mobile emulation |
| Tasks | T1 login · T2 daily reward · T3 missions · T4 solo round · T5 rankings/profile |

### Data gaps (required by skill)

| Needed | Obtained | Affected |
|--------|----------|----------|
| 5–8 real casual fans | 0 real · 1 expert proxy | All severity frequencies |
| SEQ 1–5 per task from participants | Not collected | Metrics section |
| T2 fresh claim (unclaimed day) | Already claimed (`✓ امروز`) | Reward-trust evidence |
| T3 claimable mission | None ready (progress only) | Claim-loop evidence |
| Highlight clips from users | Screenshots from proxy only | Report media |

## Task outcomes (P0)

| Task | Result | Notes |
|------|--------|-------|
| T1 ورود | **Complete** | Phone → OTP → `/prototype/home2`; hydration issue badge visible |
| T2 پاداش روزانه | **Partial** | Streak card + `✓ امروز` found; no live claim; ★ header stayed ۰ |
| T3 مأموریت | **Partial** | Missions list clear; CTAs «سولو ← / برو ←»; no claim |
| T4 یک راند | **Complete** | Play → Solo → whistle → Q1 answer → score ۱۰۰ → exit confirm → home |
| T5 رتبه/پروفایل | **Complete** | Rankings + profile reachable via URL/nav; vault/XP readable |

## Critical findings

### C1 — Dev hydration overlay competes with the product
**Evidence (P0):** Next.js «1 Issue» badge + hydration dialog text on login and through PhoneShell (`login/page.tsx`, `PhoneShell.tsx`). Overlaps bottom chrome mentally if not physically.  
**Impact:** Blocks trust; looks broken; can intercept attention during OTP and nav.  
**Rec:** Ship player builds without overlay; fix hydration at source (PhoneShell chrome / login). Effort: M.

## Major findings

### M1 — Active duel owns the first screen; solo is secondary
**Evidence (P0):** Home + Play lead with «نوبت تو / ادامه دوئل / ادامه · الان» and copy «اول این دوئل · بعد بقیه». Solo sits below the fold on Play.  
**Impact:** Reza with 10 minutes may never reach solo or may feel forced into unfinished duels.  
**Rec:** Keep duel as high-priority chip, but add equal-weight «بازی lone همین الان» primary when user intent is play-new; don’t bury solo under unfinished wait states. Effort: S–M.

### M2 — Mode / vision labels speak product English
**Evidence (P0):** Play/Solo: Elo، Vision، Kit Quiz، Logo Quiz، Who's That?، Missing XI، Career، Speed 60s، SOLO badge؛ login footer «فقط OTP»؛ solo helper «وارد آرنا شو».  
**Impact:** Language mismatch with persona; hesitation and wrong-path risk.  
**Rec:** Persian primary labels; English only as secondary subtitle if needed. Effort: S.

### M3 — Economy icons lack plain-language labels
**Evidence (P0):** Header shows ●۷۲۳ · ◆۷٬۲۰۰ · ★۰ with no words. After prior check-in, ★ remains ۰ → weak reward confirmation for T2.  
**Impact:** Can’t verify “did I get today’s reward?” without tribal knowledge.  
**Rec:** Tiny Persian labels (XP / سکه / پول یا معادل محصول) + toast with deltas on claim. Effort: S.

### M4 — Rankings list looks fake / duplicated
**Evidence (P0):** Rankings rows like `بازیکن 0001` / `0002` repeating at ۱٬۰۰۰ Bronze.  
**Impact:** Undermines “where do I stand?” motivation after T5.  
**Rec:** Seed distinct display names; show “تو” row clearly. Effort: S.

## Minor findings

- **Mi1** Streak wording density («استریک ورود»، رکورد، ✓ امروز) — scannable but jargon-heavy for first visit.  
- **Mi2** Solo setup dumps many Vision modes under classic CTA — choice overload before first whistle.  
- **Mi3** Nav click → route felt laggy in tooling (possibly overlay/hydration); worth verifying tap reliability on device.  
- **Mi4** Profile vault copy is strong, but «◆» and «فولادی ۵٬۰۰۰» still icon-heavy.

## Cosmetic findings

- English brand wordmarks (FOOTBALLICA / SOLO) fine as brand; less fine as status chips.  
- Progress «۱۶ فعال · ۳ در دید» on missions is power-user dense.

## What worked well

- OTP field labels and «ورود · برو خانه» path were clear (T1).  
- Mission titles in Persian describe real goals (T3).  
- Arena whistle → answer → score update to ۱۰۰ worked in this run (T4).  
- Exit dialog: «بدون پاداش و بدون ثبت رکورد» — excellent consequence clarity.  
- Bottom nav labels (خانه / مأموریت / بازی جدید / رتبه / پروفایل) match user language.  
- Profile XP bar and vault primary CTA are understandable once landed.

## Recommendations (priority × effort)

1. **P0** Fix hydration / remove player-facing issue overlay — Critical  
2. **P0** Rebalance Play/Home so unfinished duel doesn’t eclipse “start solo now” — Major  
3. **P1** Persianize mode names; drop Elo/OTP/آرنا from primary UI — Major  
4. **P1** Label header currencies + claim toasts with deltas — Major  
5. **P2** Clean rankings seed / highlight self — Major/Minor  
6. **P2** Collapse Vision modes behind “بیشتر” until after first classic win — Minor  

## Next steps

1. Recruit 5 casual fans; run the same task script (pilot 1 first).  
2. Capture SEQ + time-on-task; re-score severities with frequency.  
3. After fixes for C1/M1/M2, **re-test T1–T4 only** (~30 min sessions).  
4. Optional: separate session for friendly-invite code path (not covered deeply here).  
