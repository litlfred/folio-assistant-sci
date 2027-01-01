#!/usr/bin/env python3
"""msc2020-sync: keep a harnessed copy of the Mathematics Subject Classification
(MSC2020) from zbMATH Open's API, and derive the graph a folio cites.

Owner, 2026-12-28: "add MSC2020 Database as harnessed part of KG for
folio-asst-sci ... Ingest properly and expect to update." Same pattern as LCC
in folio-assistant-core (scripts/lcc-lod-sync.py, option A "Harnessed copy,
kept in sync"): the records are kept byte for byte as the authority served
them, on an orphan state branch (owner, same day: "If need to cache large data
use repo orphan branch infra"), and the graph on main is derived from them in
`folio-linked-classification/v1` (folio-assistant-core
schemas/linked-classification.ts).

Route. zbMATH Open publishes MSC2020 at
`https://api.zbmath.org/v1/classification/_search?search_string=<NN>`, which
returns every code of top-level class NN with its level, parent and titles.
One request per top-level class (00 to 99); a class that does not exist
returns nothing and is skipped. msc2020.org itself is not reachable from this
environment, and the zbMATH API is the maintained, versioned source.

Terms. MSC2020 is published by zbMATH Open and Mathematical Reviews under
CC BY-NC-SA 4.0 (msc2020.org); kept here as source data for classifying
documents, attributed, not redistributed for commercial use.

Usage:
  scripts/msc2020-sync.py crawl [--refresh] [--delay 0.5]
  scripts/msc2020-sync.py derive
  scripts/msc2020-sync.py check
  scripts/msc2020-sync.py --selftest
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RECORDS = ROOT / "linked-data-records" / "msc2020"
GRAPH = ROOT / "linked-data" / "msc2020" / "msc2020.linked-classification.json"
SCHEMA = "folio-linked-classification/v1"
SEARCH = "https://api.zbmath.org/v1/classification/_search?search_string={nn}&results_per_page=500"
IRI = "https://api.zbmath.org/v1/classification/"
USER_AGENT = "folio-assistant-msc-sync/0.1 (+https://github.com/litlfred/folio-assistant-sci)"
CONTEXT = {
    "skos": "http://www.w3.org/2004/02/skos/core#",
    "iri": "@id",
    "types": "@type",
    "notation": "skos:notation",
    "label": "skos:prefLabel",
    "broader": {"@id": "skos:broader", "@type": "@id", "@container": "@set"},
}


def fetch(url: str, delay: float) -> bytes | None:
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            data = urllib.request.urlopen(req, timeout=60).read()
            time.sleep(delay)
            return data
        except urllib.error.HTTPError as e:
            if e.code == 404:  # zbMATH's answer for a search with no hits: not a failure
                time.sleep(delay)
                return b'{"result": []}'
            print(f"retry {url}: {e}", file=sys.stderr)
            time.sleep(5 * (attempt + 1))
        except Exception as e:
            print(f"retry {url}: {e}", file=sys.stderr)
            time.sleep(5 * (attempt + 1))
    return None


def crawl(delay: float, refresh: bool = False) -> int:
    RECORDS.mkdir(parents=True, exist_ok=True)
    held, failed, t0 = [], [], time.time()
    for i in range(100):
        nn = f"{i:02d}"
        if not refresh and (RECORDS / f"{nn}.json").exists():
            held.append(nn)
            continue
        data = fetch(SEARCH.format(nn=nn), delay)
        if data is None:
            failed.append(nn)
            continue
        body = json.loads(data)
        total = (body.get("status") or {}).get("nr_total_results") or 0
        if total > len(body.get("result") or []):
            # One page holds 500; no top-level class is that large today. Fail
            # loudly rather than keep a truncated class.
            failed.append(f"{nn}: {total} results, page holds {len(body['result'])}")
            continue
        mine = [r for r in (body.get("result") or []) if r["code"].startswith(nn)]
        if not mine:
            continue
        (RECORDS / f"{nn}.json").write_bytes(data)
        held.append(nn)
    log = {
        "crawledAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "route": SEARCH,
        "roots": held,
        "failed": failed,
        "seconds": round(time.time() - t0),
    }
    (RECORDS / "crawl-log.json").write_text(json.dumps(log, indent=2) + "\n")
    print(json.dumps(log), file=sys.stderr)
    return 1 if failed else 0


def concepts_of(nn: str, raw: bytes, file: str) -> list[dict]:
    sha = hashlib.sha256(raw).hexdigest()
    out = []
    for r in json.loads(raw).get("result") or []:
        if not r["code"].startswith(nn):
            continue  # a title match from another class; that class's own file holds it
        c = {
            "iri": IRI + r["code"],
            "notation": r["code"],
            "label": r.get("long_title") or r.get("short_title") or "",
            "types": ["skos:Concept"],
            "broader": [r["parent"]] if r.get("parent") else [],
            "status": "current",
            "record": {"file": file, "sha256": sha},
        }
        out.append(c)
    return out


def derive() -> int:
    log = json.loads((RECORDS / "crawl-log.json").read_text())
    previous = {}
    if GRAPH.exists():
        previous = {c["iri"]: c for c in json.loads(GRAPH.read_text())["concepts"]}
    concepts = {}
    for f in sorted(RECORDS.glob("[0-9][0-9].json")):
        for c in concepts_of(f.stem, f.read_bytes(), f.relative_to(ROOT).as_posix()):
            concepts[c["iri"]] = c
    withdrawn = 0
    for iri, old in previous.items():
        if iri not in concepts:
            old = dict(old)
            if old.get("status") != "withdrawn":
                old["status"], old["lastSeen"] = "withdrawn", log["crawledAt"][:10]
            concepts[iri] = old
            withdrawn += 1
    # A top-level class's parent field names the top level itself ("57-XX");
    # zbMATH serves it as a concept, so the tree closes.
    graph = {
        "$schema": SCHEMA,
        "@context": CONTEXT,
        "id": "msc2020",
        "title": "Mathematics Subject Classification 2020 (MSC2020), from zbMATH Open",
        "publisher": "zbMATH Open and Mathematical Reviews",
        "scheme": "https://msc2020.org/",
        "source": {
            "route": log["route"],
            "roots": log["roots"],
            "retrievedAt": log["crawledAt"],
            "store": "branch cat/folio-assistant-sci/msc-records, mounted at linked-data-records/msc2020/",
            "terms": "MSC2020 is CC BY-NC-SA 4.0 (zbMATH Open and Mathematical Reviews); kept as attributed "
                     "source data for classification.",
        },
        "stats": {
            "concepts": len(concepts),
            "current": sum(c["status"] == "current" for c in concepts.values()),
            "withdrawn": withdrawn,
            **{f"level{n}": sum(1 for c in concepts.values() if level(c) == n) for n in (1, 2, 3)},
        },
        "producedBy": "scripts/msc2020-sync.py derive",
        "concepts": [concepts[k] for k in sorted(concepts)],
    }
    GRAPH.parent.mkdir(parents=True, exist_ok=True)
    GRAPH.write_text(json.dumps(graph, indent=1, ensure_ascii=False) + "\n")
    print(json.dumps(graph["stats"]), file=sys.stderr)
    return 0


def level(c: dict) -> int:
    n = c["notation"]
    return 1 if n.endswith("-XX") else 2 if n.endswith("xx") or n[2] == "-" else 3


def check(graph: dict, records: bool = True) -> list[str]:
    by = {c["notation"]: c for c in graph["concepts"]}
    bad = [f"{c['iri']}: broader {b} not in the graph"
           for c in graph["concepts"] for b in c["broader"] if b not in by]
    for code in by:
        seen, cur = set(), code
        while cur is not None and cur not in seen:
            seen.add(cur)
            b = by.get(cur, {}).get("broader", [])
            cur = b[0] if b else None
        if cur is not None:
            bad.append(f"{code}: broader chain has a cycle at {cur}")
    if records and RECORDS.exists():
        for c in graph["concepts"]:
            f = ROOT / c["record"]["file"]
            if c["status"] != "withdrawn" and hashlib.sha256(f.read_bytes()).hexdigest() != c["record"]["sha256"]:
                bad.append(f"{c['iri']}: record changed since derive; re-run derive")
    return bad


def selftest() -> int:
    raw = json.dumps({"result": [
        {"code": "57-XX", "level": 0, "long_title": "Manifolds and cell complexes", "parent": None},
        {"code": "57Kxx", "level": 1, "long_title": "Low-dimensional topology", "parent": "57-XX"},
        {"code": "57K10", "level": 2, "long_title": "Knot theory", "parent": "57Kxx"},
        {"code": "51H20", "level": 2, "long_title": "Topological geometries on manifolds", "parent": "51Hxx"},
    ]}).encode()
    cs = concepts_of("57", raw, "x")
    assert [c["notation"] for c in cs] == ["57-XX", "57Kxx", "57K10"], cs
    assert [level(c) for c in cs] == [1, 2, 3]
    assert check({"concepts": cs}, records=False) == []
    print("selftest ok")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("mode", nargs="?", choices=["crawl", "derive", "check"])
    ap.add_argument("--delay", type=float, default=0.5)
    ap.add_argument("--refresh", action="store_true", help="re-fetch classes already held (the sync)")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        return selftest()
    if a.mode == "crawl":
        return crawl(a.delay, a.refresh)
    if a.mode == "derive":
        return derive()
    if a.mode == "check":
        bad = check(json.loads(GRAPH.read_text()))
        for b in bad:
            print(b)
        print(f"{len(bad)} findings", file=sys.stderr)
        return 1 if bad else 0
    ap.print_help()
    return 2


if __name__ == "__main__":
    sys.exit(main())
