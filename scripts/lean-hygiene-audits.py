#!/usr/bin/env python3
"""Four general text audits for Lean hygiene: unconstrained data, sorries, classical use, and dead pointers.

Each lists CANDIDATES for a reader, never verdicts, with a grade: `strong`,
`medium`, or `weak`, which is counted but not printed unless `--weak` is given.
All four scan comments- and string-stripped Lean source where appropriate, work
under any `--root DIR` without folio-specific paths, and run in milliseconds
without invoking Lake.

unconstrained-data-field
    A `structure` or `class` that carries at least one law field (a
    propositional field) and at least one data field whose identifier never
    occurs in any law field's type (after comments and docstrings are stripped).
    Such a field can be replaced by any value without disturbing a single law,
    so questions about it are independent of the carrier's axioms. Pure data
    records with no law fields are not listed. Always strong.

real-sorry
    A bare `sorry` or `admit` token in code after stripping comments,
    docstrings and string literals. Prose such as `"sorry-free"` or docstrings
    saying "no `sorry`" are ignored. Strong inside `theorem`, `lemma`, `def`,
    `abbrev` or `instance`; medium inside `example` or top-level code.

local-classical
    A declaration (or module top-level) whose own source asks for classical
    logic: the `classical` tactic (`medium`), a named classical constant such
    as `Classical.choose` / `Classical.choice` / `Classical.em` or
    `Exists.choose` (`medium`), or `open Classical` / `open scoped Classical`
    (`weak`). Imports (`import Mathlib.Logic.Classical`) and dot-notation
    `n.choose k` are not listed.

dead-lean-pointer
    A content-block `.lean` file (one beside a `.ts` block manifest) whose
    prose names a relative `lean/<Lib>/.../*.lean` library file that does not
    exist under `--root`. Historical sentences ("does not exist", "previously
    said", "no longer exists") are skipped. Strong, noting whether the leaf
    file exists elsewhere under `--root` (wrong package / moved) or nowhere.

Usage:
    python3 lean-hygiene-audits.py [--root DIR] [--audit NAME ...] [--weak] [--json]

DIR is searched for `*.lean`, outside `.lake` and `build`. Exit 0 whatever is
found, 2 when no Lean file was read.
"""
from __future__ import annotations

import pathlib
import re
import sys

import lean_text

STRING_LIT = re.compile(r'"(?:\\.|[^"\\])*"')
FIELD_LINE = re.compile(r"^[ \t]+([A-Za-z_][A-Za-z0-9_']*)\s*:(.*)$")
LAW_SIGNAL = re.compile(
    r"(?:=|≠|≤|<|≥|>|∀|∃|↔|∧|∨|¬|\bProp\b|\bTrue\b|\bFalse\b"
    r"|\b(?:Monotone|Antitone|StrictMono|StrictAnti|Continuous|Differentiable|Measurable"
    r"|Tendsto|Filter\.Tendsto|Function\.Injective|Function\.Surjective|Function\.Bijective"
    r"|Asymptotics\.IsLittleO|Asymptotics\.IsBigO)\b)"
)

SORRY_RE = re.compile(r"(?<![\w`'])(sorry|admit)(?![\w`'])")

CLASSICAL_RX = (
    ("tactic", "medium", re.compile(r"(?<![\w.'])classical(?![\w'!?])")),
    ("constant", "medium", re.compile(r"(?<![\w])(?:Classical\.[A-Za-z_]\w*|Exists\.choose(?:_spec)?)\b")),
    ("open", "weak", re.compile(r"\bopen\b(?:[ \t]+scoped)?[^\n]*?(?<![\w.])Classical\b(?![\w.])")),
)

POINTER_RE = re.compile(
    r"(?<![\w./-])((?:\.\./|[A-Za-z0-9_.-]+/)*lean/[A-Z][A-Za-z0-9_]*/[A-Za-z0-9_/]+\.lean)"
)
RECORD_MARKERS = (
    "does not exist",
    "no longer exists",
    "no such file",
    "previously said",
    "previously read",
    "used to",
    "old header",
)

STRONG_SORRY_KINDS = {"theorem", "lemma", "def", "abbrev", "instance"}


def blank_strings(code: str) -> str:
    """Replace string literals with spaces while preserving line numbers."""
    return STRING_LIT.sub(lambda m: re.sub(r"[^\n]", " ", m[0]), code)


def carrier_fields(text: str) -> list[tuple[str, str]]:
    """Extract `(name, type)` pairs after `where` in a comment-stripped carrier."""
    m = re.search(r"\bwhere\b", text)
    if not m:
        return []
    body = text[m.end():]
    lines = body.split("\n")
    base_indent: int | None = None
    out: list[tuple[str, list[str]]] = []
    for line in lines:
        if not line.strip():
            continue
        indent = len(line) - len(line.lstrip(" \t"))
        if indent == 0:
            break
        fm = FIELD_LINE.match(line)
        if fm and (base_indent is None or indent <= base_indent):
            if base_indent is None:
                base_indent = indent
            if indent == base_indent:
                out.append((fm[1], [fm[2]]))
                continue
        if out:
            out[-1][1].append(line)
    return [(name, " ".join(parts).strip()) for name, parts in out]


def is_law_field(ty: str) -> bool:
    """Syntactic law detector: propositional type (relation, quantifier, or Prop)."""
    return bool(LAW_SIGNAL.search(ty))


def unconstrained_data_field(files: list[lean_text.Source]):
    for f in files:
        for d in f.decls:
            if d.kind not in {"structure", "class"} or not d.name:
                continue
            fs = carrier_fields(d.statement + (f":={d.proof}" if d.proof else ""))
            if not fs:
                continue
            laws = [(nm, ty) for nm, ty in fs if is_law_field(ty)]
            data = [(nm, ty) for nm, ty in fs if not is_law_field(ty)]
            if not laws or not data:
                continue
            law_text = " ".join(ty for _, ty in laws)
            free = [
                nm for nm, _ in data
                if not re.search(rf"(?<![A-Za-z0-9_.']){re.escape(nm)}(?![A-Za-z0-9_'])", law_text)
            ]
            if free:
                yield (
                    f.path,
                    d.line,
                    d.name,
                    "strong",
                    f"free data field(s) not mentioned in any of {len(laws)} law(s): {', '.join(free)}",
                )


def _enclosing_decl(decls: list[lean_text.Decl], line_no: int) -> lean_text.Decl | None:
    for d in reversed(decls):
        if d.line <= line_no < d.line + d.size:
            return d
    return None


def real_sorry(files: list[lean_text.Source]):
    for f in files:
        clean = blank_strings(f.code)
        for line_no, line in enumerate(clean.split("\n"), start=1):
            for m in SORRY_RE.finditer(line):
                token = m[1]
                d = _enclosing_decl(f.decls, line_no)
                decl_name = (d.name or d.kind) if d else "<module>"
                grade = "strong" if (d and d.kind in STRONG_SORRY_KINDS) else "medium"
                yield f.path, line_no, decl_name, grade, f"real `{token}` in code"


def local_classical(files: list[lean_text.Source]):
    for f in files:
        clean = blank_strings(f.code)
        for line_no, line in enumerate(clean.split("\n"), start=1):
            stripped = line.lstrip()
            if stripped.startswith("import "):
                continue
            for kind, grade, rx in CLASSICAL_RX:
                matches = rx.findall(line)
                if not matches:
                    continue
                d = _enclosing_decl(f.decls, line_no)
                decl_name = (d.name or d.kind) if d else "<module>"
                sample = matches[0] if isinstance(matches[0], str) else kind
                yield (
                    f.path,
                    line_no,
                    decl_name,
                    grade,
                    f"local classical {kind} ({len(matches)}x: `{sample.strip()}`)",
                )


def dead_lean_pointer(files: list[lean_text.Source]):
    existing_paths = {pathlib.PurePosixPath(f.path).as_posix() for f in files}
    by_leaf: dict[str, list[str]] = {}
    for p in sorted(existing_paths):
        leaf = pathlib.PurePosixPath(p).name
        by_leaf.setdefault(leaf, []).append(p)

    for f in files:
        if not f.in_block:
            continue
        f_dir = pathlib.PurePosixPath(f.path).parent
        lines = f.lines
        for line_no, line in enumerate(lines, start=1):
            low = line.lower()
            if any(marker in low for marker in RECORD_MARKERS):
                continue
            for m in POINTER_RE.finditer(line):
                ptr = m[1]
                # Normalize relative to the block file's directory under root.
                cand = pathlib.PurePosixPath(
                    pathlib.Path(f_dir, ptr).as_posix()
                )
                # Resolve `..` segments purely lexically within root.
                parts: list[str] = []
                escaped = False
                for seg in cand.parts:
                    if seg in ("", "."):
                        continue
                    if seg == "..":
                        if parts:
                            parts.pop()
                        else:
                            escaped = True
                            break
                    else:
                        parts.append(seg)
                resolved = "/".join(parts)
                if not escaped and resolved in existing_paths:
                    continue
                # Also accept direct root-relative pointers like `lean/Pkg/Foo.lean` if present anywhere.
                if ptr in existing_paths:
                    continue
                leaf = pathlib.PurePosixPath(ptr).name
                alts = by_leaf.get(leaf, [])
                if alts:
                    detail = f"pointer `{ptr}` missing (same leaf exists at {', '.join(alts[:3])})"
                else:
                    detail = f"pointer `{ptr}` does not exist under root"
                yield f.path, line_no, "<pointer>", "strong", detail


AUDITS = {
    "unconstrained-data-field": unconstrained_data_field,
    "real-sorry": real_sorry,
    "local-classical": local_classical,
    "dead-lean-pointer": dead_lean_pointer,
}

if __name__ == "__main__":
    sys.exit(lean_text.main(__doc__, AUDITS, graded=True))
