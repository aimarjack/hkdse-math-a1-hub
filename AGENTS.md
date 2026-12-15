# HKDSE Math Section A(1) Hub — Workspace Rules

## Architecture & Asset Hygiene
- **Zero-Build Static Only:** Never introduce bundlers, Node runtime dependencies, or external CSS/JS/LaTeX CDNs (`KaTeX`, `MathJax`, `Tailwind`, `Google Fonts`). Use shared `./assets/hub.css` (from root) or `../../assets/hub.css` (from `topics/<slug>/`).
- **Strictly Relative Paths:** All links, scripts, and fetches must use relative paths (`./...` at root, `../../...` inside `topics/<slug>/`). Zero leading `/` paths anywhere in HTML or JS.
- **No Unbuilt 404 Probes:** Include an inline `<link rel="icon" href="data:image/svg+xml,...">` on every page. Never fire automatic `HEAD`/`GET` fetches against unbuilt `Coming Soon` modules on page load (gate runtime probing behind `?autodetect=1`).
- **Copyright-Safe Repo:** Never commit `*.pdf`, `*.docx`, `*.pptx`, `*.xlsx`, or `raw-sources/`. Verify `git status --short` before committing.
- **Do Not Overwrite Shared Core Config:** Preserve `ONLINE_SYNC_ENDPOINT` in `assets/game-core.js` and existing audited modules when adding a new topic module.

## Math Rendering & Data Safety
- Validate every `data/*.json` file with `node scripts/validate-data.mjs` before building or editing topic HTML. Ensure zero LaTeX leaks (using the currency-safe regex) and zero logarithm content in `04-laws-of-indices`.
- Render math strictly with pure HTML (`<i>`, `<sup>`, `<sub>`, HTML entities, and `<span class='frac'><span>num</span><span>den</span></span>`) inside `.math-scroll` containers.
- Escape `</` as `<\/` when embedding JSON into `<script id="topic-data" type="application/json">`.
- Render `diagram_spec.description` strictly via `.textContent` (never `innerHTML`) so arrows like `<--` never corrupt DOM parsing; draw inline `<svg viewBox="0 0 360 140">` directly from `diagram_spec`.
- Support both schema variants when rendering topic metadata: `f.formula_id || f.id` and `teacher_audit_summary.board` vs. `{ ms_chan, mr_cheung, ms_wong }`.

## Responsive CSS & State Isolation
- Prevent horizontal overflow on `390px`, `820px`, and `1280px`: use `grid-template-columns: minmax(0, 1fr)` on single-column/mobile grids, `min-width: 0` on `.card`/grid children, and allow long buttons/filter chips to wrap (`white-space: normal`).
- Namespace all mastery and sync identifiers as `<slug>:Q<n>` (e.g., `01a-identities:Q1`) when calling `MathHubProgress`, `GameCore.awardCorrectAnswer`, and `GameCore.syncRecordOnline`.
- Protect mobile touch gameplay with `inputmode="none"` on answer slots, `>=44px` keypad buttons (`touch-action: manipulation`, `user-select: none`), and IME-safe physical `Enter` checks (`!e.isComposing && e.keyCode !== 229`).
