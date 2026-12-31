/**
 * Bun test wrapper for `scripts/lean-hygiene-audits.py`: verifies the four
 * general Lean hygiene text audits (unconstrained data fields, real sorries,
 * local classical use, and dead library pointers) and their CLI exit codes.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const SCRIPT = resolve(import.meta.dir, "../lean-hygiene-audits.py");
const PY_TEST = resolve(import.meta.dir, "../lean-hygiene-audits.test.py");

function runAudit(args: string[]) {
  const proc = Bun.spawnSync(["python3", SCRIPT, ...args], { stdout: "pipe", stderr: "pipe" });
  return {
    code: proc.exitCode,
    stdout: new TextDecoder().decode(proc.stdout),
    stderr: new TextDecoder().decode(proc.stderr),
  };
}

describe("lean-hygiene-audits", () => {
  test("pythonSuitePasses", () => {
    const proc = Bun.spawnSync(["python3", PY_TEST], { stdout: "pipe", stderr: "pipe" });
    const stdout = new TextDecoder().decode(proc.stdout);
    const stderr = new TextDecoder().decode(proc.stderr);
    expect(proc.exitCode, stderr || stdout).toBe(0);
    expect(stdout).toContain("ok:");
  });

  test("emptyDirectoryExitsTwo", () => {
    const dir = mkdtempSync(join(tmpdir(), "lean-hygiene-empty-"));
    try {
      const res = runAudit(["--root", dir]);
      expect(res.code).toBe(2);
      expect(res.stderr).toContain("no Lean file");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("singleAuditFilterAndJsonOutput", () => {
    const dir = mkdtempSync(join(tmpdir(), "lean-hygiene-filter-"));
    try {
      mkdirSync(join(dir, "lean/Pkg"), { recursive: true });
      writeFileSync(
        join(dir, "lean/Pkg/Sample.lean"),
        [
          "structure Bad where",
          "  freeField : Nat",
          "  pinned : Nat",
          "  law : pinned = pinned",
          "theorem t : True := by",
          "  classical",
          "  sorry",
        ].join("\n"),
      );
      const res = runAudit(["--root", dir, "--audit", "unconstrained-data-field", "--json"]);
      expect(res.code).toBe(0);
      const data = JSON.parse(res.stdout);
      expect(data.files).toBe(1);
      expect(data.findings.length).toBe(1);
      expect(data.findings[0].audit).toBe("unconstrained-data-field");
      expect(data.findings[0].decl).toBe("Bad");
      expect(data.findings[0].detail).toContain("freeField");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
