"""A PNG snapshot of a statement as the source prints it: the L1 layer, as an image.

    snapshot(pdf, statement, out_png) -> {"page": n, "width": w, "height": h} | None

The text excerpt (`cited-result-audit.py`, `excerpt`) quotes the statement's
words; a formula often does not survive text extraction, so the reader also
sees the statement as printed. This crops it from the page:

1. read the words and their boxes with poppler's `pdftotext -bbox`;
2. find where the statement starts: the run of words that best matches its
   first words;
3. follow it forward word by word to where it ends, on that page;
4. render just that box with `pdftoppm`.

**A snapshot identifies the result; it is not a copy of the work.** It covers
one statement, on one page, and never more than `MAX_PAGE_SHARE` of the page's
height: a statement longer than that is cut, and the caption says so. Where the
statement cannot be found with confidence, there is no snapshot: a wrong crop
would show the reader another result under this one's name.

Needs poppler-utils (`pdftotext`, `pdftoppm`); without them it returns None.
No Python package beyond the standard library.
"""
from __future__ import annotations

import html
import os
import re
import shutil
import subprocess
import tempfile
from typing import Any

DPI = 150
PAD = 6.0  # points left and right of the statement's box
VPAD = 2.0  # points above and below it: more reaches into the next line
MAX_PAGE_SHARE = 0.5  # the most of a page's height a snapshot shows
START_WORDS = 8  # words of the statement matched to find where it starts
MIN_START_MATCH = 6  # of those, how many must match
LOOKAHEAD = 6  # words of the page skipped at most between two of the statement

RE_PAGE = re.compile(r'<page width="(?P<w>[\d.]+)" height="(?P<h>[\d.]+)">')
RE_WORD = re.compile(r'<word xMin="(?P<x0>[\d.]+)" yMin="(?P<y0>[\d.]+)" xMax="(?P<x1>[\d.]+)" yMax="(?P<y1>[\d.]+)">(?P<t>.*?)</word>')


def norm(t: str) -> str:
    return re.sub(r"[^0-9a-z]+", "", t.lower())


def tokens(text: str) -> list[str]:
    return [w for w in (norm(x) for x in text.split()) if w]


def available() -> bool:
    return bool(shutil.which("pdftotext") and shutil.which("pdftoppm"))


def words(pdf: str) -> list[dict[str, Any]]:
    """Every word of the PDF with its page (1-based), box in points and the page's size."""
    out = subprocess.run(["pdftotext", "-bbox", pdf, "-"], capture_output=True, text=True, timeout=300, check=False)
    if out.returncode != 0:
        return []
    ws: list[dict[str, Any]] = []
    page, pw, ph = 0, 0.0, 0.0
    for line in out.stdout.splitlines():
        m = RE_PAGE.search(line)
        if m:
            page, pw, ph = page + 1, float(m["w"]), float(m["h"])
            continue
        m = RE_WORD.search(line)
        if m:
            n = norm(html.unescape(m["t"]))
            if n:
                ws.append({"page": page, "pw": pw, "ph": ph, "n": n,
                           "box": (float(m["x0"]), float(m["y0"]), float(m["x1"]), float(m["y1"]))})
    return ws


def locate(ws: list[dict[str, Any]], statement: str) -> tuple[int, int] | None:
    """(first, last) indices in `ws` of the statement, on one page, or None."""
    st = tokens(statement)
    if len(st) < MIN_START_MATCH:
        return None
    head = st[:START_WORDS]
    best, best_i = 0, -1
    for i in range(len(ws)):
        if ws[i]["n"] not in head[:3]:
            continue
        k = head.index(ws[i]["n"])  # the statement may start a word or two later
        score = sum(1 for j, t in enumerate(head[k:]) if i + j < len(ws) and ws[i + j]["n"] == t)
        if score > best:
            best, best_i = score, i - k
    if best_i < 0 or best < MIN_START_MATCH:
        return None
    page = ws[best_i]["page"]
    i, last = best_i, best_i
    for t in st:
        for j in range(i, min(i + LOOKAHEAD, len(ws))):
            if ws[j]["page"] != page:
                break
            if ws[j]["n"] == t:
                last, i = j, j + 1
                break
    return best_i, last


def snapshot(pdf: str, statement: str, out_png: str, dpi: int = DPI) -> dict[str, Any] | None:
    """Crop the statement from `pdf` into `out_png`; its page and size, or None."""
    if not available() or not os.path.isfile(pdf):
        return None
    ws = words(pdf)
    span = locate(ws, statement)
    if not span:
        return None
    sel = ws[span[0]: span[1] + 1]
    pw, ph, page = sel[0]["pw"], sel[0]["ph"], sel[0]["page"]
    x0 = max(0.0, min(w["box"][0] for w in sel) - PAD)
    y0 = max(0.0, min(w["box"][1] for w in sel) - VPAD)
    x1 = min(pw, max(w["box"][2] for w in sel) + PAD)
    y1 = min(ph, max(w["box"][3] for w in sel) + VPAD)
    # A statement on one line is as wide as it is; one over several lines takes the text width.
    if len({round(w["box"][1]) for w in sel}) > 1:
        line = [w for w in ws if w["page"] == page]
        x0 = max(0.0, min(w["box"][0] for w in line) - PAD)
        x1 = min(pw, max(w["box"][2] for w in line) + PAD)
    cut = y1 - y0 > MAX_PAGE_SHARE * ph
    if cut:
        y1 = y0 + MAX_PAGE_SHARE * ph
    s = dpi / 72.0
    X, Y, W, H = int(x0 * s), int(y0 * s), max(1, int((x1 - x0) * s)), max(1, int((y1 - y0) * s))
    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        base = os.path.join(td, "snap")
        r = subprocess.run(["pdftoppm", "-png", "-singlefile", "-r", str(dpi), "-f", str(page), "-l", str(page),
                            "-x", str(X), "-y", str(Y), "-W", str(W), "-H", str(H), pdf, base],
                           capture_output=True, timeout=300, check=False)
        if r.returncode != 0 or not os.path.isfile(base + ".png"):
            return None
        shutil.move(base + ".png", out_png)
    return {"page": page, "width": W, "height": H, "cut": cut}
