#!/usr/bin/env python3
"""Four text audits for Lean declarations that look proved and say little.

Each lists CANDIDATES for a reader, never verdicts:

constant-def
    A `def` that discards an argument, has a constant body, and is constrained
    by an `axiom`. The def gives the same term for every index, so an axiom that
    tells two indices apart collapses the object. Either half alone is usually
    correct: a quantity can really be constant, and an axiom over a placeholder
    is the ordinary library-gap pattern. The repair is `opaque`, not `def`.

decoy-hypothesis
    A class or structure with `P : Prop`, a proof `p : P` and an implication
    `f : P -> C`. Every instance must supply `C`, so a theorem proved as
    `ctx.f ctx.p` derives nothing. It is an application, not a projection, so a
    projection audit does not see it.

tautology
    A theorem with a binder or a conclusion `t = t`, both sides the same text.
    Sides that are equal only after unfolding are not found.

tactic-projection
    A theorem whose whole tactic block cites only projections of its own
    instance binders. A proof that introduces any local is not listed, so the
    count is a floor.

Usage:
    python3 lean-shape-audits.py [--root DIR] [--audit NAME ...] [--json]

DIR is searched for `*.lean`, outside `.lake`. Exit 0 whatever is found, 2 when
no Lean file was read.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import re
import sys

IDENT = r"[^\W\d][\w'₀-₉ₐ-ₜ!?]*"
MODIFIER = r"(?:noncomputable\s+|private\s+|protected\s+)*"

DEF = re.compile(rf"^\s*{MODIFIER}(?:def|abbrev)\s+({IDENT})")
AXIOM = re.compile(rf"^\s*(?:noncomputable\s+)?axiom\s+({IDENT})")
NEXT_DECL = re.compile(
    r"^\s*(?:@\[|noncomputable |private |protected |theorem |lemma |def |opaque "
    r"|abbrev |axiom |structure |class |inductive |instance |end |namespace |section )")
DISCARDED = re.compile(rf"\(\s*(?:_{IDENT}\s*)+:")

CARRIER = re.compile(rf"^\s*(?:@\[[^\]]*\]\s*)?{MODIFIER}(?:class|structure)\s+([A-Za-z_][\w'.]*)", re.A)
# The type may start on the next line, so nothing is required after the colon.
FIELD = re.compile(r"^\s+([A-Za-z_][\w']*)\s*:\s*(.*)$", re.A)

THEOREM = re.compile(rf"^\s*(?:private\s+|protected\s+|noncomputable\s+)?(?:theorem|lemma)\s+([A-Za-z_][\w.'!?]*)", re.A)
BINDER = re.compile(r"\(\s*[A-Za-z_][\w'!?]*\s*:\s*([^()]+?)\s*\)", re.A)

TACTIC_PROOF = re.compile(
    r"^(?:theorem|lemma)\s+(?P<name>[A-Za-z_][A-Za-z0-9_.']*)"
    r"(?P<sig>.*?):=\s*by\b(?P<body>.*?)"
    r"(?=^\s*(?:@\[|/--|theorem|lemma|def|structure|class|instance|abbrev|noncomputable|end|namespace|\Z))",
    re.S | re.M)
INSTANCE_BINDER = re.compile(r"\[\s*([A-Za-z_][A-Za-z0-9_']*)\s*:\s*[^\]]+\]")
TACTIC_WORDS = set(
    "refine exact intro intros rw simp constructor apply have this left right rfl "
    "trivial fun at with by using and or cases rcases obtain subst omega ring linarith "
    "norm_num positivity aesop sorry decide show change calc _ set let from id".split())


def blank_comments(src: str) -> str:
    """Replace comments with spaces, keeping every newline so line numbers hold."""
    out, i, depth = [], 0, 0
    while i < len(src):
        if depth == 0 and src.startswith("--", i):
            j = src.find("\n", i)
            j = len(src) if j < 0 else j
            out.append(" " * (j - i))
            i = j
        elif src.startswith("/-", i) or (depth and src.startswith("-/", i)):
            depth += 1 if src.startswith("/-", i) else -1
            out.append("  ")
            i += 2
        else:
            out.append(src[i] if depth == 0 or src[i] == "\n" else " ")
            i += 1
    return "".join(out)


def declaration(lines: list[str], start: int) -> str:
    end = start + 1
    while end < len(lines) and not NEXT_DECL.match(lines[end]):
        end += 1
    return "\n".join(lines[start:end])


def constant_def(files):
    defs, axioms = {}, []
    for path, _, code in files:
        lines = code.split("\n")
        for i, line in enumerate(lines):
            if m := DEF.match(line):
                sig, sep, body = declaration(lines, i).partition(":=")
                if sep and DISCARDED.search(sig) and re.fullmatch(r"[\w'.]+", body.strip()):
                    defs[m[1]] = (path, i + 1, body.strip())
            elif m := AXIOM.match(line):
                axioms.append((m[1], declaration(lines, i)))
    for name, (path, line, body) in sorted(defs.items()):
        used = [a for a, text in axioms if re.search(rf"(?<![\w']){re.escape(name)}(?![\w'])", text)]
        if used:
            yield path, line, name, f":= {body}, constrained by {', '.join(used)}"


def carriers(code: str):
    """(name, line, {field: type}) for each class or structure; a type may span lines."""
    name, start, fields, last = None, 0, {}, None
    for i, line in enumerate(code.split("\n") + ["end"], 1):
        head = CARRIER.match(line)
        if name and (head or (line.strip() and not line[0].isspace())):
            yield name, start, fields
            name = None
        if head:
            name, start, fields, last = head[1], i, {}, None
        elif name and (f := FIELD.match(line)):
            last = f[1]
            fields[last] = f[2]
        elif name and last and line.strip():
            fields[last] = f"{fields[last]} {line.strip()}".strip()


def decoy_hypothesis(files):
    for path, _, code in files:
        for name, line, fields in carriers(code):
            types = {field: t.strip() for field, t in fields.items()}
            for prop in (field for field, t in types.items() if t == "Prop"):
                proofs = [field for field, t in types.items() if t == prop]
                uses = [field for field, t in types.items()
                        if re.match(rf"{re.escape(prop)}\s*(?:→|->)", t)]
                if proofs and uses:
                    yield path, line, f"{name}.{prop}", f"proof {proofs[0]}, used by {', '.join(uses)}"


def opens_proof(line: str) -> bool:
    """Whether `:=` on this line starts the proof, not a `let` or `have` in the statement."""
    return ":=" in line and not re.search(r"\b(?:let|have|set)\b[^:]*:=|^\s*(?:let|have|set|obtain)\b", line)


def tautology(files):
    for path, _, code in files:
        lines = code.split("\n")
        for i, line in enumerate(lines):
            if not (m := THEOREM.match(line)):
                continue
            end = i
            while end < min(i + 39, len(lines) - 1) and not (
                    opens_proof(lines[end]) or re.search(r"\bby\s*$", lines[end])):
                end += 1
            statement = "\n".join(lines[i:end + 1])
            slots = BINDER.findall(statement)
            if c := re.search(r":\s*([^:]+?)\s*(?::=|$)", statement.strip().split("\n")[-1]):
                slots.append(c[1])
            for slot in slots:
                # Both ends anchored: a suffix match reads `f (e l) = e l` as `e l = e l`.
                sides = [side.strip() for side in slot.split("=")]
                if len(sides) == 2 and sides[0] == sides[1] and len(sides[0]) > 1:
                    yield path, i + 1, m[1], slot.strip()
                    break


def tactic_projection(files):
    for path, src, _ in files:
        for m in TACTIC_PROOF.finditer(src):
            binders = INSTANCE_BINDER.findall(m["sig"])
            words = [w for w in re.findall(r"\b([A-Za-z_][A-Za-z0-9_'.]*)", m["body"]) if w not in TACTIC_WORDS]

            def projected(word):
                return any(word.startswith(b + ".") for b in binders) or word.split(".")[0][:1].isupper()

            if binders and any(map(projected, words)) and all(projected(w) or "." in w for w in words):
                yield path, src[:m.start()].count("\n") + 1, m["name"], f"context {', '.join(binders)}"


AUDITS = {
    "constant-def": constant_def,
    "decoy-hypothesis": decoy_hypothesis,
    "tautology": tautology,
    "tactic-projection": tactic_projection,
}


def run(root: pathlib.Path, names=tuple(AUDITS)):
    """(number of files read, findings) for the chosen audits."""
    files = []
    for path in sorted(root.rglob("*.lean")):
        if ".lake" not in path.parts and path.is_file():
            src = path.read_text(encoding="utf-8", errors="replace")
            files.append((str(path.relative_to(root)), src, blank_comments(src)))
    return len(files), [
        {"audit": name, "file": path, "line": line, "decl": decl, "detail": detail}
        for name in names for path, line, decl, detail in AUDITS[name](files)]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=".", help="directory to search (default: the working directory)")
    ap.add_argument("--audit", action="append", choices=AUDITS, help="run only this audit; repeatable")
    ap.add_argument("--json", action="store_true", help="print the findings as JSON")
    args = ap.parse_args()
    names = args.audit or list(AUDITS)
    read, findings = run(pathlib.Path(args.root), names)
    if not read:
        print(f"no Lean file under {args.root}: nothing was audited", file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps({"files": read, "audits": names, "findings": findings}, ensure_ascii=False, indent=1))
        return 0
    print(f"{read} Lean files")
    for name in names:
        rows = [f for f in findings if f["audit"] == name]
        print(f"\n{name}: {len(rows)} candidate(s)")
        for f in rows:
            print(f"  {f['decl']}  {f['file']}:{f['line']}\n      {f['detail']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
