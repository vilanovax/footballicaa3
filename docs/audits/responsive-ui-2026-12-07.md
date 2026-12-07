# Responsive UI Test — Footballica

═══════════════════════════════════════
RESPONSIVE UI TEST  
URL: http://localhost:3000  
Routes: `/prototype/home2`, `/play`, `/profile`, `/login`, `/missions2`, `/rankings2`  
Viewports: Mobile 390×844 · Desktop 1440×900  

VERDICT: **Conditional Pass** → **Pass** after tap-target fix (2026-12-07)  
  Mobile:  Pass (H-1 fixed; re-probed ≥44px)  
  Desktop: Pass (phone-shell centering intentional)  

Findings remaining: Critical 0 · High 0 · Medium 2 · Low 2  
H-1: ✓ fixed (`min-h-11` / `min-height: 2.75rem` on listed controls)  
═══════════════════════════════════════

## Progress
- [x] URL + routes locked
- [x] Mobile viewport + screenshots
- [x] Mobile layout probes
- [x] Mobile primary interactions (nav, accordion, profile sheet)
- [x] Desktop viewport + screenshots
- [x] Desktop layout probes
- [x] Diff mobile vs desktop
- [x] Report delivered

## Probe summary

| Route | Mobile overflow | Desktop overflow | Notes |
|-------|-----------------|------------------|-------|
| home2 | none | none | shell full-bleed @390; centered @1440 |
| play | doc none; 3 decorative blur orbs past edges | none | intentional stadium glow |
| profile | none | — | edit sheet opens full-width in shell |
| login | none | — | input/CTA ≥48×48 ✅ |
| missions2 | none | — | daily/weekly tabs ~36px tall |
| rankings2 | — | none | podium + list OK in shell |

Desktop shell: **390×820 centered** (`left≈525` on 1440) — by design (`PhoneShell`), not a stranded-mobile bug.

---

## Findings

### H-1 — Primary/secondary links under 44×44 on mobile
- **Viewport:** Mobile  
- **Routes:** home2, play, profile, missions2  
- **Observed:**  
  - `مرکز دوئل ←` ≈ **17×57**  
  - `FOOTBALLICA` brand ≈ **23×89**  
  - `Rating … Gold II` ≈ **15×91**  
  - `ویرایش` ≈ **34×68**  
  - `جایگاه تو در رتبه` ≈ **17×71**  
  - missions tabs `روزانه` / `هفتگی` ≈ **36×174**  
  - play rows `کد دعوت` ≈ **33×64**; accordion `همه مودها` ≈ **41×362**  
- **Expected:** Primary actions ≥ 44×44  
- **Evidence:** CDP tap probe; `resp-mobile-home2-fold.png`, `resp-mobile-play-fold.png`, `resp-mobile-profile-fold.png`, `resp-mobile-missions-fold.png`  
- **Suspected:** `PhoneShell` header links; `Home2Client` duel-center link; `ProfileEdit` trigger; missions tab buttons; `PlayClient` compact rows  
- **Fix:** `min-h-11` (44px) on text links/tabs; expand hit area with padding without changing visual weight

### M-1 — Profile edit sheet initial values flash demo on open
- **Viewport:** Both (seen on mobile)  
- **Route:** `/prototype/profile`  
- **Observed:** Sheet fields briefly / initially showed `امیررامتین` / `ramtin_fc` while page heading was `اسموک تست` / `@smoke_ui`  
- **Expected:** Sheet opens with live profile values  
- **Evidence:** a11y snapshot vs screenshot `resp-mobile-profile-fold.png`  
- **Suspected:** `ProfileEditSheet` `initial` from demo before fetch settles  
- **Fix:** Don’t open sheet until profile loaded; or sync `initial` when `view` updates

### M-2 — Play page decorative elements extend past viewport
- **Viewport:** Mobile  
- **Route:** `/prototype/play`  
- **Observed:** 3 elements with `left < 0` / `right > 390` (blur orbs); **document** `scrollWidth === clientWidth` (no sideways scroll)  
- **Expected:** Acceptable if clipped by shell overflow:hidden  
- **Evidence:** Probe B samples  
- **Suspected:** `.waiting-stage` / absolute blur divs  
- **Fix:** Ensure `.phone-shell` / main has `overflow-x: hidden` (verify); no change if already clipped

### L-1 — Desktop is phone-column only
- **Viewport:** Desktop  
- **Observed:** App never expands past ~390px; large gutters left/right  
- **Expected:** Intentional for PhoneShell product; not a Fail  
- **Evidence:** `resp-desktop-home2-fold.png`, shell probe centered  
- **Fix:** Optional later: tablet/desktop expanded layout — out of current design system

### L-2 — Bottom nav / content density
- **Viewport:** Mobile  
- **Observed:** Lobby tiles + duel card + check-in compete; no overflow; CTAs reachable  
- **Evidence:** `resp-mobile-home2-fold.png`  
- **Fix:** Polish only — reduce secondary link chrome size conflicts with H-1

---

## Interactions smoke

| Action | Viewport | Result |
|--------|----------|--------|
| Bottom tab → play (soft) | Mobile | Click focused but stayed on home once; hard navigate to `/play` worked |
| Expand `همه مودها` | Mobile | Accordion opened 10 modes ✅ |
| Profile `ویرایش` sheet | Mobile | Dialog opened; close/scrollable ✅ |
| Login form sizes | Mobile | Input 48×324, CTA 50×324 ✅ |
| Rankings podium | Desktop | Loaded LIVE board ✅ |

---

## Diff mobile vs desktop

| Intentional | Bug |
|-------------|-----|
| PhoneShell full-bleed @390 vs centered column @1440 | Sub-44px text links (H-1) |
| Same component tree both viewports | Profile sheet demo flash (M-1) |
| Bottom nav always present | Soft nav flake on center play tab (observe) |

---

## Fix order
1. **H-1** bump tap targets on duel-center, edit, ranking link, mission tabs, brand row  
2. **M-1** gate edit sheet on loaded profile  
3. **M-2** confirm overflow-x clip on shell  
4. Optional desktop wide layout later  

Screenshots under Cursor browser-screenshots: `resp-mobile-*`, `resp-desktop-*`.
