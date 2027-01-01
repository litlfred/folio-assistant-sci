#!/usr/bin/env python3
"""
Exercise `lean-hygiene-audits.py` on a small Lean tree: each of the four audits
finds its worked cases, grades them, and leaves sound declarations alone.

Run: python3 scripts/lean-hygiene-audits.test.py
"""
from __future__ import annotations

import importlib.util
import json
import pathlib
import subprocess
import sys
import tempfile

SCRIPT = pathlib.Path(__file__).with_name("lean-hygiene-audits.py")
sys.path.insert(0, str(SCRIPT.parent))
spec = importlib.util.spec_from_file_location("hygiene", SCRIPT)
audits = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audits)  # type: ignore[union-attr]

FILES = {
    "lean/MyLib/Carriers.lean": """
import Mathlib.Logic.Classical

-- Pure data record: no law fields, so must not be flagged.
structure PureData where
  alpha : Nat
  beta : Nat

-- Constrained structure: every data field appears in a law.
structure GoodGroup (G : Type) where
  mul : G -> G -> G
  one : G
  one_mul : forall x, mul one x = x

-- Unconstrained data field: `tag` is mentioned only in a docstring, never in a law.
structure LooseHopf (A : Type) where
  /-- The tag is described in prose (`tag = one`) but unconstrained by any law. -/
  tag : A
  one : A
  one_eq : one = one
""",
    "lean/MyLib/Proofs.lean": """
/-- This module proves `good` sorry-free; no `sorry` or `admit` appears in code. -/
def note : String := "sorry admit classical open Classical Classical.choice"

theorem good (n k : Nat) : n = n := rfl

-- SORRY: comment mentions are ignored
theorem badSorry : 1 = 2 := by
  sorry

lemma badAdmit : 2 = 3 := by
  admit

example : 3 = 4 := by
  sorry

open Classical

theorem usesTactic : True := by
  classical
  trivial

noncomputable def usesConst (h : Exists fun x : Nat => x = 0) : Nat :=
  Classical.choose h

def binomialDot (n k : Nat) : Nat := n.choose k
""",
    "chapter/block-ok.lean": """
-- Points to an existing library file: ../lean/MyLib/Carriers.lean
-- Previously said ../lean/MyLib/OldDeleted.lean does not exist.
theorem okBlock : True := trivial
""",
    "chapter/block-dead.lean": """
-- Claims formalisation lives at ../lean/WrongLib/Carriers.lean
-- And also points to ../lean/MyLib/MissingForever.lean
theorem deadBlock : True := trivial
""",
    ".lake/Skipped.lean": """
theorem lakeSorry : False := sorry
""",
}

WANT = {
    "unconstrained-data-field": {
        ("lean/MyLib/Carriers.lean", "LooseHopf", "strong"),
    },
    "real-sorry": {
        ("lean/MyLib/Proofs.lean", "badSorry", "strong"),
        ("lean/MyLib/Proofs.lean", "badAdmit", "strong"),
        ("lean/MyLib/Proofs.lean", "example", "medium"),
    },
    "local-classical": {
        ("lean/MyLib/Proofs.lean", "<module>", "weak"),
        ("lean/MyLib/Proofs.lean", "usesTactic", "medium"),
        ("lean/MyLib/Proofs.lean", "usesConst", "medium"),
    },
    "dead-lean-pointer": {
        ("chapter/block-dead.lean", "<pointer>", "strong"),
    },
}

with tempfile.TemporaryDirectory() as tmp:
    root = pathlib.Path(tmp)
    empty = subprocess.run([sys.executable, str(SCRIPT), "--root", tmp], capture_output=True, text=True)
    if empty.returncode != 2:
        sys.exit(f"an empty directory exits {empty.returncode}, want 2")
    for name, text in FILES.items():
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_text(text, encoding="utf-8")
    for block in ("block-ok", "block-dead"):
        (root / f"chapter/{block}.ts").write_text("", encoding="utf-8")

    read, findings = audits.lean_text.run(audits.AUDITS, root)
    cli_default = subprocess.run([sys.executable, str(SCRIPT), "--root", tmp], capture_output=True, text=True)
    cli_json = subprocess.run([sys.executable, str(SCRIPT), "--root", tmp, "--json", "--weak"], capture_output=True, text=True)

if read != len(FILES) - 1:
    sys.exit(f"read {read} files, want {len(FILES) - 1}")
if cli_default.returncode != 0 or cli_json.returncode != 0:
    sys.exit(f"CLI exited non-zero: default={cli_default.returncode} json={cli_json.returncode}")

for audit, want in WANT.items():
    got = {(f["file"], f["decl"], f["grade"]) for f in findings if f["audit"] == audit}
    if got != want:
        sys.exit(f"{audit}: got {sorted(got)}\n  want {sorted(want)}")

dead_details = [f["detail"] for f in findings if f["audit"] == "dead-lean-pointer"]
if len(dead_details) != 2:
    sys.exit(f"dead-lean-pointer: expected 2 findings, got {dead_details}")
if not any("same leaf exists at lean/MyLib/Carriers.lean" in d for d in dead_details):
    sys.exit(f"expected wrong-package leaf hint in {dead_details}")
if not any("MissingForever.lean" in d and "does not exist under root" in d for d in dead_details):
    sys.exit(f"expected rot finding for MissingForever.lean in {dead_details}")

if "<module>" in cli_default.stdout:
    sys.exit(f"weak finding must be counted but hidden without --weak:\n{cli_default.stdout}")
if "local-classical: 0 strong, 2 medium, 1 weak" not in cli_default.stdout:
    sys.exit(f"unexpected local-classical count line:\n{cli_default.stdout}")

payload = json.loads(cli_json.stdout)
if payload["files"] != len(FILES) - 1 or len(payload["findings"]) != 9:
    sys.exit(f"unexpected JSON payload: {payload}")

print("ok: 9 candidates across 4 audits found and graded, every sound declaration left alone")
