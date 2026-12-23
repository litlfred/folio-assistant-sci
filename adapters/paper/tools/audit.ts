/**
 * Read-only audits that only a paper folio can use: each reads a `.tex` file, a
 * `.lean` file or a theorem-like block kind. On a document folio they would
 * answer nothing and look like a clean report, so the document adapter does not
 * offer them; its own audits are in
 * `folio-assistant-core/adapters/document/tools/audit.ts`.
 *
 * Each tool runs one pipeline script and returns its findings.
 *
 * @module folio-assistant-sci/adapters/paper/tools/audit
 */

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runPipeline, asToolText } from "../../../../folio-assistant-core/adapters/document/tools/_pipeline.js";

/** Uniform read-only audits: no arguments (some with `--json`). */
export const AUDITS: { tool: string; script: string; json?: boolean; desc: string }[] = [
  { tool: "latex_overfull", script: "latex-overfull-report", json: true,
    desc: "Report overfull \\hbox (table/math/identifier spills) in the rendered LaTeX. Read-only." },
  { tool: "tex_source_audit", script: "audit-tex-source",
    desc: "Audit the rendered .tex source for known issues (seams, spacing, etc.). Read-only." },
  { tool: "dangling_remarks", script: "find-dangling-remarks",
    desc: "Find remark blocks not attached to a definition/result (dangling). Read-only." },
  { tool: "conditional_class_audit", script: "conditional-class-banner-audit",
    desc: "Check conditional-class banner discipline on theorem-like blocks. Read-only." },
  { tool: "wall_violations", script: "wall-violations-sweep",
    desc: "Sweep for base-ring / domain-boundary ('wall') violations in Lean/content. Read-only." },
  { tool: "conjectural_propagation", script: "conjectural-propagation-audit",
    desc: "Audit propagation of conjectural status through dependent results. Read-only." },
  { tool: "trivial_skeleton_audit", script: "trivial-skeleton-audit",
    desc: "Flag trivial/placeholder proof skeletons. Read-only (prints to stdout)." },
  { tool: "tex_validate", script: "validate-tex", json: true,
    desc: "Structural validation of rendered .tex (no compile). Read-only." },
];

function registerUniform(server: McpServer): void {
  for (const a of AUDITS) {
    server.tool(a.tool, a.desc, {}, async () =>
      asToolText(a.tool, runPipeline(a.script, a.json ? ["--json"] : [])),
    );
  }
}

/** The audits that read `.tex`, `.lean`, or a math block kind. */
export function registerPaperAuditTools(server: McpServer): void {
  registerUniform(server);

  // lean_compile_audit has read-only modes.
  server.tool(
    "lean_compile_audit",
    "Lean compile / witness status audit. mode=list (current status, read-only) " +
      "or mode=stale (witnesses stale vs source hash, read-only).",
    {
      mode: z.enum(["list", "stale"]).default("list").describe("list | stale (both read-only)"),
    },
    async ({ mode }) => asToolText("lean_compile_audit", runPipeline("lean-compile-audit", [`--${mode}`])),
  );

  // proof ↔ narrative equivalence sweep (read-only via --dry-run --json).
  server.tool(
    "proof_narrative_equiv",
    "Audit that each block's narrative proof matches its Lean counterpart " +
      "(read-only: runs as a dry-run, JSON findings).",
    {},
    async () => asToolText("proof_narrative_equiv", runPipeline("proof-narrative-lean-equiv-sweep", ["--dry-run", "--json"])),
  );
}
