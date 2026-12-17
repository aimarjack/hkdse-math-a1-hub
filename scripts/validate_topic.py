#!/usr/bin/env python3
"""
validate_topic.py - Zero-dependency validator & single-source HTML injector
for math topic JSON files (e.g., data/04-laws-of-indices.json).

Usage:
  python3 scripts/validate_topic.py data/04-laws-of-indices.json
  python3 scripts/validate_topic.py data/04-laws-of-indices.json --print-schema
  python3 scripts/validate_topic.py data/04-laws-of-indices.json --strict
  python3 scripts/validate_topic.py data/04-laws-of-indices.json --inject topics/04-laws-of-indices/index.html
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

LATEX_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("raw $$ delimiter", re.compile(r"\$\$")),
    ("raw $...$ inline math", re.compile(r"(?<!\\)\$(?!\s)(?:[^$\n]{1,120})(?<!\s)(?<!\\)\$(?![0-9])")),
    ("\\( ... \\) delimiter", re.compile(r"\\\(|\\\)")),
    ("\\[ ... \\] delimiter", re.compile(r"\\\[|\\\]")),
    (
        "LaTeX command",
        re.compile(r"\\(?:frac|dfrac|tfrac|times|div|cdot|sqrt|pm|mp|neq|leq|geq|angle|degree|text|mathrm)\b"),
    ),
]

PLACEHOLDER_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("TODO/FIXME marker", re.compile(r"\b(?:TODO|FIXME|TBD|PLACEHOLDER)\b")),
    ("Lorem ipsum stub", re.compile(r"lorem\s+ipsum", re.IGNORECASE)),
]

UNSAFE_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("inline <script> tag", re.compile(r"<\s*script\b", re.IGNORECASE)),
    ("inline event handler", re.compile(r"\bon[a-z]+\s*=", re.IGNORECASE)),
    ("javascript: URL", re.compile(r"javascript\s*:", re.IGNORECASE)),
    ("eval() call", re.compile(r"\beval\s*\(")),
    ("alert()/confirm() call", re.compile(r"\b(?:window\.)?(?:alert|confirm)\s*\(")),
]

BILINGUAL_KEYS: list[tuple[str, str]] = [
    ("en", "zh"),
    ("en", "zh-HK"),
    ("en", "zh_HK"),
    ("en", "zh-Hant"),
    ("en", "zh_hant"),
    ("en", "zhHant"),
    ("en", "tc"),
    ("EN", "TC"),
    ("en", "chi"),
]

VOID_TAGS = {
    "br", "hr", "img", "input", "meta", "link", "area",
    "base", "col", "embed", "source", "track", "wbr",
}

DATA_START = "<!-- TOPIC_DATA_START -->"
DATA_END = "<!-- TOPIC_DATA_END -->"


class TagBalanceChecker(HTMLParser):
    """Checks basic open/close tag balance inside HTML snippets."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=False)
        self.stack: list[str] = []
        self.errors: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        if t not in VOID_TAGS:
            self.stack.append(t)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        return

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in VOID_TAGS:
            return
        if not self.stack:
            self.errors.append(f"unexpected closing </{t}>")
            return
        if self.stack[-1] == t:
            self.stack.pop()
            return
        if t in self.stack:
            while self.stack and self.stack[-1] != t:
                unclosed = self.stack.pop()
                self.errors.append(f"unclosed <{unclosed}> before </{t}>")
            if self.stack:
                self.stack.pop()
        else:
            self.errors.append(f"mismatched closing </{t}> (expected </{self.stack[-1]}>)")

    def finish(self) -> list[str]:
        for unclosed in reversed(self.stack):
            self.errors.append(f"unclosed <{unclosed}>")
        return self.errors


def norm_option(value: Any) -> str:
    if isinstance(value, dict):
        for k in ("html", "text", "label", "en", "value"):
            if k in value and isinstance(value[k], (str, int, float)):
                return norm_option(value[k])
        return json.dumps(value, ensure_ascii=False, sort_keys=True)
    text = html.unescape(str(value))
    return re.sub(r"\s+", " ", text).strip()


def check_string(path: str, text: str, errors: list[str], warnings: list[str]) -> None:
    if not text.strip():
        return
    for label, pat in LATEX_PATTERNS:
        if pat.search(text):
            errors.append(f"{path}: forbidden {label} -> {text[:80]!r}")
    for label, pat in PLACEHOLDER_PATTERNS:
        if pat.search(text):
            errors.append(f"{path}: {label} -> {text[:80]!r}")
    for label, pat in UNSAFE_PATTERNS:
        if pat.search(text):
            warnings.append(f"{path}: potentially unsafe {label} -> {text[:80]!r}")
    if "<" in text and ">" in text:
        checker = TagBalanceChecker()
        checker.feed(text)
        checker.close()
        for err in checker.finish():
            errors.append(f"{path}: malformed HTML ({err})")


def check_bilingual_dict(path: str, obj: dict[str, Any], errors: list[str], warnings: list[str]) -> None:
    keys = set(obj.keys())
    for k_en, k_zh in BILINGUAL_KEYS:
        if k_en in keys and k_zh in keys:
            en_val, zh_val = obj[k_en], obj[k_zh]
            if isinstance(en_val, str) and isinstance(zh_val, str):
                if en_val.strip() and not zh_val.strip():
                    errors.append(f"{path}: empty '{k_zh}' translation for non-empty '{k_en}'")
                elif zh_val.strip() and not en_val.strip():
                    errors.append(f"{path}: empty '{k_en}' text for non-empty '{k_zh}'")
            elif isinstance(en_val, list) and isinstance(zh_val, list) and len(en_val) != len(zh_val):
                errors.append(
                    f"{path}: bilingual list length mismatch ({k_en}={len(en_val)}, {k_zh}={len(zh_val)})"
                )
        elif k_en in keys and len(keys) <= 2:
            if not any(z in keys for _, z in BILINGUAL_KEYS):
                warnings.append(f"{path}: contains '{k_en}' without matching Traditional Chinese key")

    en_suffixed = [k for k in obj if re.search(r"(?:_en|En|_EN)$", k)]
    for k_en in en_suffixed:
        base = re.sub(r"(?:_en|En|_EN)$", "", k_en)
        candidates = [
            f"{base}_zh", f"{base}_zh_hk", f"{base}_zhHant",
            f"{base}_tc", f"{base}Zh", f"{base}Tc", f"{base}_ZH",
        ]
        matched = [c for c in candidates if c in obj]
        if not matched:
            warnings.append(f"{path}.{k_en}: missing paired Chinese field")
            continue
        for k_zh in matched:
            en_val, zh_val = obj[k_en], obj[k_zh]
            if isinstance(en_val, str) and isinstance(zh_val, str):
                if en_val.strip() and not zh_val.strip():
                    errors.append(f"{path}.{k_zh}: empty translation for '{k_en}'")
                elif zh_val.strip() and not en_val.strip():
                    errors.append(f"{path}.{k_en}: empty text for '{k_zh}'")


def check_question_dict(path: str, obj: dict[str, Any], errors: list[str], warnings: list[str]) -> None:
    opts = obj.get("options") or obj.get("choices")
    if not (isinstance(opts, list) and opts):
        return
    normed = [norm_option(o) for o in opts]
    seen: dict[str, int] = {}
    for idx, n in enumerate(normed):
        if not n:
            errors.append(f"{path}.options[{idx}]: empty option")
        elif n in seen:
            errors.append(f"{path}.options[{idx}]: duplicate option matches index {seen[n]} ({n!r})")
        else:
            seen[n] = idx

    ans_key = next(
        (k for k in ("answerIndex", "answer_index", "correctIndex", "correct_index", "answer", "correct") if k in obj),
        None,
    )
    if ans_key is None:
        warnings.append(f"{path}: question has options but no answer/correct key")
    else:
        ans = obj[ans_key]
        if isinstance(ans, int) and not isinstance(ans, bool):
            if ans < 0 or ans >= len(opts):
                errors.append(f"{path}.{ans_key}: index {ans} out of range for {len(opts)} options")
        elif isinstance(ans, str):
            ans_norm = ans.strip()
            letters = ["A", "B", "C", "D", "E", "F"]
            if ans_key.lower().endswith("index") and not ans_norm.isdigit():
                errors.append(f"{path}.{ans_key}: expected integer index, got {ans!r}")
            elif ans_norm.upper() in letters[: len(opts)] and len(ans_norm) == 1:
                pass
            elif norm_option(ans) in normed:
                pass
            elif isinstance(opts[0], dict) and any(
                isinstance(o.get("id"), str) and o["id"] == ans_norm for o in opts
            ):
                pass
            else:
                warnings.append(f"{path}.{ans_key}: value {ans!r} does not match option text, id, or letter")

    has_feedback = any(
        k in obj for k in ("solution", "solution_html", "explanation", "steps", "workedSteps", "hint", "hints")
    )
    if not has_feedback:
        warnings.append(f"{path}: question has no hint, explanation, or solution field")


def walk(node: Any, path: str, errors: list[str], warnings: list[str]) -> None:
    if isinstance(node, str):
        check_string(path, node, errors, warnings)
    elif isinstance(node, list):
        for i, item in enumerate(node):
            walk(item, f"{path}[{i}]", errors, warnings)
    elif isinstance(node, dict):
        check_bilingual_dict(path, node, errors, warnings)
        check_question_dict(path, node, errors, warnings)
        for k, v in node.items():
            walk(v, f"{path}.{k}" if path else k, errors, warnings)


def summarize_schema(node: Any, indent: int = 0, max_depth: int = 5) -> list[str]:
    pad = "  " * indent
    if indent >= max_depth:
        return [f"{pad}... ({type(node).__name__})"]
    if isinstance(node, dict):
        lines = []
        for k, v in node.items():
            if isinstance(v, dict):
                lines.append(f"{pad}- {k}: object ({len(v)} keys)")
                lines.extend(summarize_schema(v, indent + 1, max_depth))
            elif isinstance(v, list):
                lines.append(f"{pad}- {k}: array[{len(v)}]")
                if v:
                    lines.extend(summarize_schema(v[0], indent + 1, max_depth))
            else:
                lines.append(f"{pad}- {k}: {type(v).__name__}")
        return lines
    if isinstance(node, list):
        lines = [f"{pad}- array[{len(node)}]"]
        if node:
            lines.extend(summarize_schema(node[0], indent + 1, max_depth))
        return lines
    return [f"{pad}- {type(node).__name__}"]


def inject_into_html(json_path: Path, html_path: Path) -> None:
    raw = json.loads(json_path.read_text(encoding="utf-8"))
    # Escape </ so embedded JSON cannot prematurely terminate <script>
    payload = json.dumps(raw, ensure_ascii=False, indent=2).replace("</", "<\\/")
    block = f'{DATA_START}\n<script id="topic-data" type="application/json">\n{payload}\n</script>\n{DATA_END}'
    content = html_path.read_text(encoding="utf-8")
    pattern = re.compile(re.escape(DATA_START) + r".*?" + re.escape(DATA_END), re.DOTALL)
    if not pattern.search(content):
        raise ValueError(f"Markers {DATA_START} ... {DATA_END} not found in {html_path}")
    html_path.write_text(pattern.sub(lambda _: block, content, count=1), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate math topic JSON and optionally inject into HTML.")
    parser.add_argument("json_file", type=Path, help="Path to data/<NN>-<slug>.json")
    parser.add_argument("--print-schema", action="store_true", help="Print a concise schema outline of the JSON")
    parser.add_argument("--strict", action="store_true", help="Treat warnings as errors (exit code 1)")
    parser.add_argument("--inject", type=Path, help="Inject validated JSON into target HTML between TOPIC_DATA markers")
    args = parser.parse_args()

    if not args.json_file.exists():
        print(f"ERROR: file not found: {args.json_file}", file=sys.stderr)
        return 2

    try:
        data = json.loads(args.json_file.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"ERROR: invalid JSON: {exc}", file=sys.stderr)
        return 1

    if args.print_schema:
        print(f"Schema outline for {args.json_file}:")
        for line in summarize_schema(data):
            print(line)
        print()

    errors: list[str] = []
    warnings: list[str] = []
    walk(data, "$", errors, warnings)

    if isinstance(data, dict):
        if not any(k in data for k in ("concepts", "sections", "laws", "lessons", "modules")):
            warnings.append("$: no standard concepts/laws/sections key found at root")
        if not any(k in data for k in ("questions", "exercises", "practice", "tiers", "bank")):
            warnings.append("$: no standard questions/exercises/practice/tiers key found at root")

    for w in warnings:
        print(f"WARN:  {w}")
    for e in errors:
        print(f"ERROR: {e}")

    print(f"\nSummary: {len(errors)} error(s), {len(warnings)} warning(s)")

    if errors or (args.strict and warnings):
        return 1

    if args.inject:
        try:
            inject_into_html(args.json_file, args.inject)
            print(f"Injected validated JSON into {args.inject}")
        except Exception as exc:
            print(f"ERROR: injection failed: {exc}", file=sys.stderr)
            return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
