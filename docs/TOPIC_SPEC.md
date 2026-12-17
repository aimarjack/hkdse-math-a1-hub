# Interactive Math Topic Webpage & Mini-Game Spec

Standard architecture for all self-contained topic pages under `topics/<NN>-<slug>/index.html` and their source JSON files under `data/<NN>-<slug>.json`.

## 1. Single Source of Truth & File Layout
- Canonical data lives exclusively in `data/<NN>-<slug>.json`. Never hand-edit embedded JSON inside `index.html`.
- Embed validated JSON into `topics/<NN>-<slug>/index.html` exclusively between these markers via `scripts/validate_topic.py --inject`:
  ```html
  <!-- TOPIC_DATA_START -->
  <script id="topic-data" type="application/json">...</script>
  <!-- TOPIC_DATA_END -->
  ```
- Do not add a secondary runtime `fetch('../../data/...')` over HTTP. One embedded source guarantees `file://`, Google Sites iframes, and GitHub Pages always render identical content without silent drift.
- Use relative paths only (`../../index.html`, `./topics/<NN>-<slug>/index.html`). Never use leading `/` paths.

## 2. Routing, Progress Sync & Zero-Build Rules
- Single self-contained HTML file per topic (`<style>` and `<script>` inline). Zero external CDNs, fonts, frameworks, KaTeX, or MathJax.
- Hash routing only: `#overview`, `#concept-1` through `#concept-N` (generated dynamically from the JSON), `#practice`, and `#game`.
- Wrap all `localStorage` reads/writes inside `try { ... } catch { ... }` with an in-memory fallback.
- Match the repository's shared root progress key if sibling topics (`topics/01-*`..`03-*`) define one, AND save per-topic progress under `mathHub_progress_<NN>-<slug>` with `"schemaVersion": 1` (`{ schemaVersion: 1, completedConcepts: [], practice: {}, game: { bestStreak: 0, bestRank: 0 } }`).

## 3. Pure HTML Math Typography & Accessibility
- Forbidden everywhere in HTML, JS, and JSON: `$...$`, `$$...$$`, `\(...\)`, `\[...\]`, and raw LaTeX commands (`\frac`, `\times`, `\div`, `\sqrt`, etc.).
- Use native HTML tags and entities exclusively:
  - Powers/subscripts: `<sup>...</sup>`, `<sub>...</sub>`
  - Operators/variables: `&times;`, `&divide;`, `&minus;`, `&plusmn;`, `&ne;`, `&le;`, `&ge;`, `&radic;`, `<i>a</i>`, `<i>x</i>`, `<i>y</i>`
  - Stacked fractions:
    ```html
    <span class="frac" aria-label="numerator over denominator">
      <span class="num">...</span>
      <span class="den">...</span>
    </span>
    ```
    Styled with:
    ```css
    .frac { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; white-space: nowrap; margin: 0 0.18em; line-height: 1.1; }
    .frac > .num { border-bottom: 1.5px solid currentColor; padding: 0 0.22em 0.08em; }
    .frac > .den { padding: 0.08em 0.22em 0; }
    ```
- Add meaningful `aria-label` attributes on `.frac` expressions and interactive game slots so screen readers read exponents and denominators accurately.

## 4. Bilingual Contract (`EN / 繁中`)
- Every user-visible string (nav tabs, buttons, prompts, hints, distractor diagnostics, modal guides, game feedback, End-of-Round Dossier) must switch cleanly between English (`EN`) and Hong Kong Traditional Chinese (`繁中`).
- Zero untranslated English fallback messages in `繁中` mode.

## 5. Modern Web Primitives & Safety Rules
- Use native `<dialog>` modals (with `@starting-style`, `transition-behavior: allow-discrete`, `overlay`, `display`), exclusive `<details name="...">` accordions, `:focus-visible` outlines, `scrollbar-gutter: stable`, `min-height: 100dvh`, `overscroll-behavior: contain`, and `@media (prefers-reduced-motion: reduce)`.
- Guard every Enter-to-submit handler with `!e.isComposing && e.keyCode !== 229`.
- Forbidden: `window.alert()`, `window.confirm()`, `eval()`, `new Function()`, fixed `100vh` viewport shells, `// TODO` stubs, or truncated arrays.

## 6. Mini-Game Visual Theme & Mobile/iPad Ergonomics
- Scope the mini-game's **light-mode girlish chic theme** cleanly inside `#game` so the outer topic shell matches sibling chapters seamlessly:
  - Light canvas (`#fffafc`, `#f8f5ff`, `#ffffff` cards) paired with WCAG AA dark plum/berry ink (`#2d2235`, `#9d174d`, `#5b21b6`).
  - Synthesized Web Audio SFX with mute toggle and an End-of-Round Diagnostic Dossier suitable for Google Classroom / eClass screenshots.
- Require a **multi-step anti-guessing flow** (e.g., identify valid law/first step before filling answer slots).
- Prefer **tappable structured answer slots** driven by a custom on-screen keypad over free-text `^` typing.
- Mobile/iPad requirements:
  - Touch targets `>= 44px x 44px` with `>= 8px` gap and `touch-action: manipulation` (`touch-action: none` on draggable SVGs).
  - Use `inputmode="none"` (or `<button>` slot elements) so iOS/Android system keyboards never cover custom keypads; keep any native input `font-size: max(16px, 1rem)`.
  - Zero horizontal overflow at `375x812`, `768x1024`, and `1280x800`.
  - Respect `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`.

## 7. Non-Circular Procedural Self-Audit
- Every procedural game must expose a one-click **100-Case Self-Audit** button inside its Field Guide `<dialog>`.
- Never validate generated answers by reusing the generator's algebraic helper. Use **independent numerical spot-checking**:
  - Evaluate the raw unsimplified expression and the target simplified answer independently across 3 distinct non-trivial prime/decimal test assignments (e.g., `(x, y, n) = (2.3, 1.7, 3)`, `(1.9, 2.7, 2)`, `(3.1, 1.3, 4)`).
  - Confirm zero `NaN`/`Infinity`/division-by-zero values and relative error `< 1e-9` for every assignment across all 100 generated cases, plus verify all slot constraints (e.g., positive indices only, reduced fraction numerator/denominator).

## 8. Git Safety & Verification Checklist
- Work on a dedicated feature branch (`git checkout -b feat/topic-<NN>-<slug>`) before editing root `index.html`.
- Run `python3 scripts/validate_topic.py data/<NN>-<slug>.json --print-schema` before coding and `--inject topics/<NN>-<slug>/index.html` after updating JSON.
- Browser verification over local HTTP must check: zero `console.error` / `pageerror`, every hash route, `EN / 繁中` toggle, wrong-answer trap diagnostics, `localStorage` persistence after reload, working `← Back to Hub` link, 3 viewports (`375x812`, `768x1024`, `1280x800`), 100-case self-audit (`0` failures), and **server teardown** before finishing.
