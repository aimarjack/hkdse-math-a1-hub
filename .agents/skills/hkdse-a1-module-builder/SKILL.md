---
name: hkdse-a1-module-builder
description: >-
  Build, verify, activate, QA, and deploy HKDSE Mathematics Section A(1) Revision Hub
  skill modules in hkdse-math-a1-hub. Use when saving audited data/<slug>.json banks,
  creating topics/<slug>/index.html study + game pages, updating the 13-module Hub
  registry, running multi-viewport browser QA, or publishing to GitHub Pages.
---

# HKDSE Section A(1) Module Builder

Follow this workflow whenever adding or updating a focused skill module in `hkdse-math-a1-hub`.

## 1. 8-Unit / 13-Module Registry Map

| Unit | Code | Slug | Game Title | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Unit 1 | `A1-01A` | `01a-identities` | Identity Decoder | Active |
| Unit 1 | `A1-01B` | `01b-factorization` | Factor Atelier | — |
| Unit 2 | `A1-02` | `02-percentages-compound-interest` | Boutique Ledger | Active (52 Qs) |
| Unit 3 | `A1-03A` | `03a-linear-equations` | Equation Weaver | — |
| Unit 3 | `A1-03B` | `03b-linear-inequalities` | Balance Ribbon | — |
| Unit 4 | `A1-04` | `04-laws-of-indices` | Index Vault | Strictly integral indices; NO logs |
| Unit 5 | `A1-05A` | `05a-mensuration-sectors` | Arc Compass | — |
| Unit 5 | `A1-05B` | `05b-mensuration-cones-spheres` | Prism Studio | — |
| Unit 6 | `A1-06` | `06-coordinate-geometry-lines` | Grid Detective | — |
| Unit 7 | `A1-07A` | `07a-simultaneous-equations` | Dual Solver | — |
| Unit 7 | `A1-07B` | `07b-change-of-subject` | Formula Tailor | — |
| Unit 8 | `A1-08A` | `08a-statistics` | Data Postcard | — |
| Unit 8 | `A1-08B` | `08b-basic-probability` | Chance Studio | — |

## 2. Pre-Build Data Validation

1. Save the audited JSON to `data/<slug>.json`.
2. Run:
   ```bash
   node scripts/validate-data.mjs
   ```
   Confirm `[PASS]` for all files in `data/` before building HTML. Do not proceed if LaTeX leaks or missing schema keys are reported.

## 3. Build `topics/<slug>/index.html`

Use `topics/01a-identities/index.html` (12-question structured blueprint) or `topics/02-percentages-compound-interest/index.html` (52-question multi-set blueprint) as the template:

- **Shell & Assets:** Include inline SVG favicon, `../../assets/hub.css`, `../../assets/progress.js`, `../../assets/game-core.js`, and `../../index.html` back link. Preserve the light-mode girlish chic palette, `EN / 繁中` toggle, 2-row compact mobile HUD (`L1`/`L2`/`L3`), fixed 5-tab bottom bar (`<768px`), desktop tabs (`>=768px`), and persistent Quick Formula `<dialog>`.
- **Embedded + HTTP JSON:** Embed sanitized JSON (`JSON.stringify(obj).replace(/<\//g, '<\\/')`) in `<script id="topic-data" type="application/json">` with a non-blocking `fetch('../../data/<slug>.json')` refresh over HTTP.
- **Tabs `#overview`, `#formulas`, `#practice`:**
  - Render `sub_skills`, `formulas` (`f.formula_id || f.id`), `teacher_audit_summary` (support both `.board` array and reviewer object keys), and all questions with Tier/Sub-Skill filters plus `<details>` 3-stage Progressive Reveal (`1. Hint` -> `2. Common Trap` -> `3. Step-by-Step Solution & Answer`).
  - Render any `diagram_spec` as clean inline `<svg viewBox="0 0 360 140">` and set captions strictly via `.textContent`.
- **`#skills` Interactive Explorer:** Include sub-skill cards (`S1`–`S4`) plus a topic-specific interactive explorer (`>=44px` controls, stacked `<768px`, side-by-side `>=768px`, with a `Reset` action).
- **`#game` 6-Upgrade Mastery Game Blueprint:**
  1. **Tier-Adapted Opening Checkpoints:** Lock Step 2 inputs until the student passes Step 1 (L1 exact move, L2 decision rule/method, L3 first cascade link).
  2. **Unicode-Safe, Whitespace-Free Normalization:** Normalize with `.normalize('NFKC').replace(/[−–—]/g, '-').replace(/\s+/g, '').toLowerCase()`; for multi-unknown questions, test both labeled (`a=3,b=4`) and positional (`3,4`) assemblies against `acceptable_plain_answers`.
  3. **Trap Warning Before Streak Loss:** Detect high-frequency HKDSE traps and show `.feedback-warn` with `common_error_note` on the first trap slip before resetting streak.
  4. **Multi-Slot Guardrails:** Render separate labeled inputs with `.is-active-slot` focus ring, `Editing: <var>` pill, `Next Slot` cycling, duplicate sign/symbol collapse (`--` -> `-`), and zero-penalty empty-slot prompt (`"Fill all unknown boxes"`).
  5. **Docked Touch Math Keypad:** `>=44px` keys, `inputmode="none"`, `touch-action: manipulation`, topic-appropriate operator keys (e.g., `:`, `/`, `π`, `√`, `$`, `%`, `−`), and IME-safe physical `Enter`.
  6. **Namespaced Mastery & Sync:** Prefix keys with `<slug>:` (`<slug>:Q1` … `<slug>:Qn`) in `MathHubProgress`, `GameCore.awardCorrectAnswer`, and `GameCore.syncRecordOnline()`, and preserve `GameCore` `ONLINE_SYNC_ENDPOINT`.

## 4. Activate Module in `index.html`

- Flip `active: true` for `<slug>` in `MODULES` inside `index.html` and update the static fallback text for active count/question total (`hub-active-count`, `hub-mastery-summary`, `#status-filter-row`) to match dynamically computed totals.
- Do not modify already-active modules or `assets/game-core.js` endpoint settings.

## 5. Static Audit, 3-Viewport QA & GitHub Pages Deploy

1. **Static & Diff Audit:**
   ```bash
   node scripts/validate-data.mjs && git status --short && git diff --name-only
   ```
   Verify zero external URLs (excluding `http://www.w3.org/2000/svg`) and zero leading `/` paths in modified/created HTML files.
2. **Responsive Browser QA (`python3 -m http.server 8765`):**
   - Navigate directly to `http://localhost:8765/index.html` and `http://localhost:8765/topics/<slug>/index.html` (avoid relying solely on localhost in-page link clicks if headless sandbox flags `::1` loopback).
   - Verify at `390x844`, `820x1180`, and `1280x800`: zero horizontal overflow across all 5 tabs, zero console errors, interactive explorer actions, `EN / 繁中` switch, NameGuard rejection/acceptance, Step 1 checkpoints, trap warning before streak loss, keypad/multi-slot grading across L1–L3, and mastery persistence back to `index.html`.
   - Stop the local HTTP server daemon cleanly after QA.
3. **Commit, Push & Verify Live Build:**
   ```bash
   git add data/<slug>.json topics/<slug>/index.html index.html
   git commit -m "Add <CODE> <Title> webpage, explorer, and <GameTitle> game"
   git push origin main
   ```
   Poll `gh api repos/<owner>/<repo>/pages/builds/latest` until `commit` matches `git rev-parse HEAD` and `status === "built"`, then report clickable `file://` links and live URLs.
