#!/usr/bin/env python3
"""Three text audits for Lean declarations that assert too much, or nothing.

Each lists CANDIDATES for a reader, never verdicts, with a grade: `strong`,
`medium`, or `weak`, which is counted but not printed unless `--weak` is given.

wide-axiom
    An `axiom` stated for more than its subject: over every value of a structure
    of this folio that need not satisfy the claim's hypotheses (strong), over
    two functions or containers that may have to belong together (medium), or an
    `axiom X : Type` about which nothing can be said (medium). To decide, build
    the smallest value of the domain and evaluate the claim on it.

empty-carrier
    A class or structure with no field, or whose fields are all a bare `Prop`
    or `True`. Any instance satisfies it, so a theorem that assumes it is
    conditional on nothing. Always strong.

one-sided-binder
    A claim without a proof that ranges over what was meant to be fixed. In
    `axiom f (n : ℕ) : 3 ≤ n` a side of the relation is the bound variable
    itself, so `n = 0` proves `False` (strong). A relation between fields of an
    arbitrary structure (medium) is false when the fields are independent. In
    `∀ x (z : ℝ), tr (s x) = z * tr x` the left side cannot depend on `z`, so
    `tr` is zero (medium; weak when only the left side has the variable). A
    variable in a hypothesis is constrained and is not listed. `--proved` lists
    proved theorems and constrained variables too, all weak: they are true, and
    may only be stated oddly.

Usage:
    python3 lean-assertion-audits.py [--root DIR] [--audit NAME ...] [--proved] [--weak] [--json]

DIR is searched for `*.lean`, outside `.lake`. Exit 0 whatever is found, 2 when
no Lean file was read.
"""
from __future__ import annotations

import argparse
import collections
import json
import pathlib
import re
import sys

HEAD = re.compile(r"^(axiom|class|structure)\s+([A-Za-z_][\w'.]*)", re.M)
NEXT = re.compile(
    r"^(?:axiom|class|structure|theorem|lemma|def|abbrev|instance|noncomputable|example|end|namespace|open|section|@\[)",
    re.M)
CARRIER = re.compile(r"^(?:structure|class)\s+([A-Za-z_][\w']*)([^\n]*)", re.M)
CLAIM = re.compile(r"^(axiom|theorem|lemma)\s+([A-Za-z0-9_.']+)\s*((?:[^\n]|\n[ \t]+)*)", re.M)

# The type of a binder says what it is; its name does not.
TYPED_BINDER = re.compile(r"([\(\{\[])\s*([\w'\s₀-₉]+?)\s*:\s*([^\)\}\]]+)[\)\}\]]")
PROPOSITION = re.compile(r"[<>=≤≥≠∈∉∣]|∀|∃|¬|Prop\b|Nonempty\b")
FAMILY = re.compile(r"→|->|\b(?:List|Multiset|Finset|Array|Fin)\b")

EXPLICIT_BINDER = re.compile(r"([(\[{])\s*([A-Za-z0-9_'’ ]+?)\s*:\s*[^)\]}]+?[)\]}]")
BINDER_TYPE = re.compile(r"[(\[{][^:()\[\]{}]*:([^)\]}]*)[)\]}]")


def blank_comments(src: str) -> str:
    """Replace comments with spaces, keeping every newline so line numbers hold."""
    out, i, depth = [], 0, 0
    while m := re.compile(r"/-|-/" if depth else r"--[^\n]*|/-").search(src, i):
        before = src[i:m.start()]
        out.append((re.sub(r"[^\n]", " ", before) if depth else before) + " " * len(m[0]))
        depth += {"/-": 1, "-/": -1}.get(m[0], 0)
        i = m.end()
    return "".join(out) + (re.sub(r"[^\n]", " ", src[i:]) if depth else src[i:])


def line_of(code: str, at: int) -> int:
    return code.count("\n", 0, at) + 1


def bodies(code: str):
    """(kind, name, line, text) of each axiom, class and structure."""
    for m in HEAD.finditer(code):
        end = NEXT.search(code, m.start() + 1)
        yield m[1], m[2], line_of(code, m.start()), code[m.start():end.start() if end else len(code)]


def wide_axiom(files, proved):
    declared = {m[1]: bool(re.search(r":\s*Prop\b", m[2])) for _, code in files for m in CARRIER.finditer(code)}
    for path, code in files:
        for kind, name, line, text in bodies(code):
            if kind != "axiom":
                continue
            signature = text.split(":=")[0]
            binders = TYPED_BINDER.findall(signature)
            if not binders and re.search(r":\s*Type\b", signature):
                yield path, line, name, "medium", "a type about which nothing is assumed"
                continue
            data = [(names.strip(), t.strip()) for bracket, names, t in binders
                    if bracket != "[" and not re.match(r"(?:Type|Sort)\b", t) and not PROPOSITION.search(t)]
            # True for a `Prop`-valued structure, which is a hypothesis; None for a type of a library.
            is_prop = [declared.get(t.split()[0].split(".")[-1]) for _, t in data]
            structures = [f"{n} : {t}" for (n, t), prop in zip(data, is_prop) if prop is False]
            families = [f"{n} : {t}" for n, t in data if FAMILY.search(t)]
            if structures and True not in is_prop:
                yield path, line, name, "strong", "for every " + ", ".join(structures)
            elif len(families) > 1:
                yield path, line, name, "medium", "independently for " + ", ".join(families)


def empty_carrier(files, proved):
    for path, code in files:
        for kind, name, line, text in bodies(code):
            if kind == "axiom":
                continue
            first, *rest = text.split("\n")
            fields = [x.strip() for x in rest if x.startswith((" ", "\t")) and ":" in x]
            if not fields and "extends" not in first:
                yield path, line, name, "strong", "no field"
            elif fields and all(re.fullmatch(r"\w+\s*:\s*(?:Prop|True)", f) for f in fields):
                yield path, line, name, "strong", "only " + ", ".join(fields)


def top_level(text: str, opening="([{", closing=")]}"):
    """(index, character) of each character outside every bracket."""
    depth = 0
    for i, ch in enumerate(text):
        if ch in opening:
            depth += 1
        elif ch in closing:
            depth -= 1
        elif depth == 0:
            yield i, ch


def relation(text: str):
    """(left, relation, right) at the first `=`, `≤`, `≥`, `<` or `>` outside brackets, or None."""
    for i, ch in top_level(text):
        around = text[max(i - 1, 0):i], text[i + 1:i + 2]
        if ch in "≤≥" or (ch == "=" and around[0] not in tuple("<>!:=") and around[1] not in ("=", ">")) or (
                ch in "<>" and around[0].isspace() and around[1].isspace()):
            return text[:i], ch, text[i + 1:]
    return None


def quantified(statement: str):
    """(binders, body), from `∀ binders, body` or `binders : body`, or None."""
    if m := re.search(r"∀([^,]*),(.*)", statement, re.S):
        return m[1], m[2]
    for i, ch in top_level(statement, "([{⦃", ")]}⦄"):
        if ch == ":" and statement[i + 1:i + 2] not in ("=", ":") and statement[i - 1:i] != ":":
            return statement[:i], statement[i + 1:]
    return None


def one_sided_binder(files, proved):
    for path, code in files:
        for m in CLAIM.finditer(code):
            kind, name, rest = m.groups()
            unproved = kind == "axiom" or "sorry" in rest or not (":=" in rest or re.search(r"\bby\b", rest))
            if not (unproved or proved) or not (split := quantified(rest.split(":=")[0])):
                continue
            binders, body = split
            arrows = [i for i, ch in top_level(body) if ch == "→"]
            start = arrows[-1] + 1 if arrows else 0
            if not (sides := relation(body[start:])):
                continue
            left, sign, right = sides
            given = body[:start] + " " + " ".join(BINDER_TYPE.findall(binders))
            for bracket, names in EXPLICIT_BINDER.findall(binders):
                for var in names.split() if bracket == "(" else ():
                    word = re.compile(rf"(?<![A-Za-z0-9_']){re.escape(var)}(?![A-Za-z0-9_'])")
                    on_left, on_right = bool(word.search(left)), bool(word.search(right))
                    constrained = bool(word.search(given))
                    if on_left == on_right or (constrained and not proved):
                        continue
                    if sign != "=" and (right if on_right else left).strip() == var:
                        grade, detail = "strong", f"`{var}` is a whole side of `{sign}`"
                    elif not arrows and re.search(rf"(?<![A-Za-z0-9_']){re.escape(var)}\.", left + sign + right):
                        grade, detail = "medium", f"`{sign}` between fields of an arbitrary `{var}`"
                    elif sign == "=" and len(var) <= 3:
                        # A long name on one side is usually the subject of a definition.
                        grade, detail = ("medium" if on_right else "weak"), f"`{var}` is only on the {'right' if on_right else 'left'} of `=`"
                    else:
                        continue
                    yield path, line_of(code, m.start()), name, grade if unproved and not constrained else "weak", detail


AUDITS = {
    "wide-axiom": wide_axiom,
    "empty-carrier": empty_carrier,
    "one-sided-binder": one_sided_binder,
}


def run(root: pathlib.Path, names=tuple(AUDITS), proved=False):
    """(number of files read, findings) for the chosen audits."""
    files = [(str(p.relative_to(root)), blank_comments(p.read_text(encoding="utf-8", errors="replace")))
             for p in sorted(root.rglob("*.lean")) if ".lake" not in p.parts and p.is_file()]
    return len(files), [
        {"audit": name, "file": path, "line": line, "decl": decl, "grade": grade, "detail": detail}
        for name in names for path, line, decl, grade, detail in AUDITS[name](files, proved)]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=".", help="directory to search (default: the working directory)")
    ap.add_argument("--audit", action="append", choices=AUDITS, help="run only this audit; repeatable")
    ap.add_argument("--proved", action="store_true", help="one-sided-binder: read proved theorems and constrained variables too")
    ap.add_argument("--weak", action="store_true", help="also list the weak candidates")
    ap.add_argument("--json", action="store_true", help="print the findings as JSON")
    args = ap.parse_args()
    names = args.audit or list(AUDITS)
    read, findings = run(pathlib.Path(args.root), names, args.proved)
    if not read:
        print(f"no Lean file under {args.root}: nothing was audited", file=sys.stderr)
        return 2
    counts = {name: collections.Counter(f["grade"] for f in findings if f["audit"] == name) for name in names}
    shown = [f for f in findings if args.weak or f["grade"] != "weak"]
    if args.json:
        print(json.dumps({"files": read, "counts": counts, "findings": shown}, ensure_ascii=False, indent=1))
        return 0
    print(f"{read} Lean files")
    for name in names:
        print(f"\n{name}: " + ", ".join(f"{counts[name][g]} {g}" for g in ("strong", "medium", "weak")))
        for f in shown:
            if f["audit"] == name:
                print(f"  {f['grade']}  {f['decl']}  {f['file']}:{f['line']}\n      {f['detail']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
