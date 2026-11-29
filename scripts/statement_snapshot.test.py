#!/usr/bin/env python3
"""
Exercise `statement_snapshot.py`, and `cited-result-audit.py --snapshots`, on a
two-page PDF made here: a statement is found and cropped from its own page, a
statement the PDF does not hold gets no snapshot, and the realisation file
names the PNG beside the excerpt.

Needs poppler-utils and reportlab (to make the PDF); says so and exits 0 when
either is missing, since neither is this script's to install.

Run: python3 scripts/statement_snapshot.test.py
"""
from __future__ import annotations

import importlib.util
import json
import os
import struct
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))


def load(name: str, file: str):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)  # type: ignore[union-attr]
    return m


SNAP = load("statement_snapshot", "statement_snapshot.py")
CRA = load("cra", "cited-result-audit.py")

THM = ("Theorem I. For all x and y in the quantum torus the five term relation holds, "
       "and the dilogarithm satisfies the pentagon identity in every case considered here.")


def make_pdf(path: str) -> None:
    from reportlab.lib.pagesizes import letter
    from reportlab.pdfgen import canvas
    c = canvas.Canvas(path, pagesize=letter)
    c.drawString(72, 720, "Introduction. This page says nothing that a reader would cite as a result.")
    c.showPage()
    c.drawString(72, 720, "Some words before the statement, which a snapshot must leave out.")
    y = 680
    for line in (THM[:80], THM[80:]):  # two lines, between one line of context above and one below
        c.drawString(72, y, line)
        y -= 14
    c.drawString(72, 560, "Proof. Words after the statement, which a snapshot must leave out too.")
    c.save()


def png_size(path: str) -> tuple[int, int]:
    with open(path, "rb") as fh:
        head = fh.read(24)
    return struct.unpack(">II", head[16:24])


def main() -> int:
    if not SNAP.available():
        print("skip — poppler-utils (pdftotext, pdftoppm) is not installed")
        return 0
    try:
        import reportlab  # noqa: F401
    except ImportError:
        print("skip — reportlab is not installed, so no PDF can be made to crop")
        return 0
    failures: list[str] = []
    with tempfile.TemporaryDirectory() as td:
        pdf = os.path.join(td, "doc1.pdf")
        make_pdf(pdf)
        out = os.path.join(td, "thm.png")
        got = SNAP.snapshot(pdf, THM, out)
        if not got or got["page"] != 2 or not os.path.isfile(out):
            failures.append(f"the statement is cropped from its own page: {got}")
        else:
            w, h = png_size(out)
            # The statement's two lines and, as grep -B/-A would, the page's lines around it:
            # here one above and one below (the page has no more), so not the whole page.
            if (w, h) != (got["width"], got["height"]) or got["context"] != [1, 1] or got["cut"]:
                failures.append(f"the crop holds the statement with its context: {(w, h)} {got}")
            elif not (150 < h < 0.7 * 11 * 150):
                failures.append(f"the context lines are in the crop, and the page is not: {h}px")
            try:
                import PIL  # noqa: F401
                if not got["marked"]:
                    failures.append("with Pillow, the statement is marked in the margin")
            except ImportError:
                pass
        if SNAP.snapshot(pdf, "A lemma about something else entirely that this PDF never prints anywhere.", os.path.join(td, "no.png")):
            failures.append("a statement the PDF does not hold gets no snapshot")

        # Through the audit: a held PDF, one cited statement with a Lean form.
        root = os.path.join(td, "repo")
        lib = os.path.join(root, "library")
        os.makedirs(os.path.join(lib, "doc1"))
        os.replace(pdf, os.path.join(lib, "doc1", "doc1.pdf"))
        with open(os.path.join(lib, "doc1", "candidates.json"), "w") as fh:
            json.dump({"candidates": [{"kind": "theorem", "number": "I", "statement": THM}]}, fh)
        docs = {"doc1": {"statements": [{"claim": "doc1#theorem:I",
                                          "excerpt": {"text": THM[:40], "truncated": True, "layer": "L1"},
                                          "realisations": []},
                                         {"claim": "doc1#theorem:II", "realisations": []}]}}
        real = os.path.join(td, "site", "assets", "library", "realisations")
        n = CRA.add_snapshots(docs, CRA.Library(lib), real, "assets/library/realisations")
        s1, s2 = docs["doc1"]["statements"]
        want = "assets/library/realisations/snapshots/doc1/theorem-I.png"
        if n != 1 or (s1.get("snapshot") or {}).get("href") != want or s1["snapshot"].get("page") != 2:
            failures.append(f"the realisation file names the PNG at its site route: {n} {s1.get('snapshot')}")
        if not os.path.isfile(os.path.join(real, "snapshots", "doc1", "theorem-I.png")):
            failures.append("the PNG is written beside the realisation files")
        if "snapshot" in s2:
            failures.append("a statement with no excerpt (its text withheld) gets no snapshot")
    if failures:
        print("FAIL")
        for f in failures:
            print("  -", f)
        return 1
    print("ok — a statement is cropped from its page, an absent one is not, and the file names the PNG")
    return 0


if __name__ == "__main__":
    sys.exit(main())
