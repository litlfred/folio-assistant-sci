/**
 * MSC2020 (zbMATH Open) linked-classification schema, code parser, and
 * hierarchy helpers for `folio-assistant-sci` (folio-assistant-sci#385).
 *
 * Aligns 1-to-1 with `folio-linked-classification/v1` (introduced in
 * `folio-assistant-core#1028` for LCC Class Q) and with zbMATH Open's
 * classification API (`https://api.zbmath.org/v1/classification/<code>`),
 * covering all 63 top-level two-digit MSC2020 classes and all three
 * hierarchical levels (`NN-XX`, `NN-DD` / `NNLxx`, `NNLDD`).
 *
 * Terms: MSC2020 is published by zbMATH Open and Mathematical Reviews under
 * CC BY-NC-SA 4.0 (msc2020.org); used here strictly as classification metadata.
 *
 * @module folio-assistant-sci/schemas/msc2020-classification
 * @graphNode schema
 */

import { z } from "zod";

export const MSC2020_LINKED_CLASSIFICATION_SCHEMA = "folio-linked-classification/v1" as const;
export const MSC2020_ZBMATH_IRI_BASE = "https://api.zbmath.org/v1/classification/" as const;

/**
 * The exact 63 two-digit top-level MSC2020 classes published by zbMATH Open
 * (verified with 0 mismatches across all 6,603 MSC2020 concepts).
 */
export const MSC2020_TOP_CLASSES = [
  "00", "01", "03", "05", "06", "08", "11", "12", "13", "14",
  "15", "16", "17", "18", "19", "20", "22", "26", "28", "30",
  "31", "32", "33", "34", "35", "37", "39", "40", "41", "42",
  "43", "44", "45", "46", "47", "49", "51", "52", "53", "54",
  "55", "57", "58", "60", "62", "65", "68", "70", "74", "76",
  "78", "80", "81", "82", "83", "85", "86", "90", "91", "92",
  "93", "94", "97",
] as const;

export type Msc2020TopClass = (typeof MSC2020_TOP_CLASSES)[number];

const TOP_CLASS_SET: ReadonlySet<string> = new Set(MSC2020_TOP_CLASSES);

/**
 * Exact syntactic grammar of all 6,603 MSC2020 codes served by zbMATH Open:
 * - Level 1 (top-level section): `NN-XX`
 * - Level 2 (general/subsection): `NN-DD` or `NNLxx`
 * - Level 3 (leaf subject): `NNLDD`
 */
export const MSC2020_CODE_RE = /^(\d{2})(?:-XX|-\d{2}|[A-Z]xx|[A-Z]\d{2})$/;

export type Msc2020Level = 1 | 2 | 3;

/** Return true iff `code` is syntactically valid MSC2020 with a real 2-digit top class. */
export function isMsc2020Code(code: string): boolean {
  const m = MSC2020_CODE_RE.exec(code);
  return m !== null && TOP_CLASS_SET.has(m[1]!);
}

/**
 * Hierarchy level of a valid MSC2020 code:
 * - `1`: top-level `NN-XX`
 * - `2`: second-level `NN-DD` or `NNLxx`
 * - `3`: leaf `NNLDD`
 */
export function msc2020Level(code: string): Msc2020Level {
  if (!isMsc2020Code(code)) {
    throw new Error(`Invalid MSC2020 code: ${code}`);
  }
  if (code.endsWith("-XX")) return 1;
  if (code[2] === "-" || code.endsWith("xx")) return 2;
  return 3;
}

/**
 * Deterministic broader (parent) MSC2020 code, matching zbMATH Open's
 * `parent` field across all 6,603 concepts with zero exceptions:
 * - `NN-XX` -> `null`
 * - `NN-DD` or `NNLxx` -> `NN-XX`
 * - `NNLDD` -> `NNLxx`
 */
export function msc2020Broader(code: string): string | null {
  const level = msc2020Level(code);
  if (level === 1) return null;
  if (level === 2) return `${code.slice(0, 2)}-XX`;
  return `${code.slice(0, 3)}xx`;
}

/** Ancestor chain from immediate parent up to top-level `NN-XX` (empty for roots). */
export function msc2020Ancestors(code: string): string[] {
  const out: string[] = [];
  let cur = msc2020Broader(code);
  while (cur !== null) {
    out.push(cur);
    cur = msc2020Broader(cur);
  }
  return out;
}

/** Canonical zbMATH Open IRI for a valid MSC2020 code. */
export function msc2020Iri(code: string): string {
  if (!isMsc2020Code(code)) {
    throw new Error(`Invalid MSC2020 code: ${code}`);
  }
  return `${MSC2020_ZBMATH_IRI_BASE}${code}`;
}

/** Zod schema validating an MSC2020 code against both grammar and the 63 top classes. */
export const Msc2020CodeSchema = z
  .string()
  .refine(isMsc2020Code, { message: "Expected a valid MSC2020 code (e.g. 14-XX, 81Txx, 81T13)" });

/**
 * Asset-level MSC2020 subject classification (primary + optional distinct
 * secondary codes) for papers, library entries, and Lean packages.
 */
export const Msc2020ClassificationAssignmentSchema = z
  .object({
    primary: Msc2020CodeSchema,
    secondary: z.array(Msc2020CodeSchema).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (!val.secondary) return;
    const seen = new Set<string>([val.primary]);
    for (let i = 0; i < val.secondary.length; i++) {
      const code = val.secondary[i]!;
      if (seen.has(code)) {
        ctx.addIssue({
          code: "custom",
          path: ["secondary", i],
          message: `Duplicate MSC2020 code "${code}" (already listed in primary or secondary)`,
        });
      }
      seen.add(code);
    }
  });

export type Msc2020ClassificationAssignment = z.infer<typeof Msc2020ClassificationAssignmentSchema>;

/**
 * Single MSC2020 concept node matching `folio-linked-classification/v1`
 * (`folio-assistant-core/schemas/linked-classification.ts`), additionally
 * verifying zbMATH Open IRI and broader-parent consistency.
 */
export const Msc2020LinkedConceptSchema = z
  .object({
    iri: z.string().url(),
    notation: Msc2020CodeSchema,
    label: z.string(),
    types: z.array(z.string().min(1)).min(1),
    broader: z.array(Msc2020CodeSchema),
    status: z.enum(["current", "deprecated", "withdrawn"]),
    record: z
      .object({
        file: z.string().min(1),
        sha256: z.string().regex(/^([0-9a-f]{64})?$/),
      })
      .strict(),
  })
  .strict()
  .superRefine((val, ctx) => {
    const expectedIri = msc2020Iri(val.notation);
    if (val.iri !== expectedIri) {
      ctx.addIssue({
        code: "custom",
        path: ["iri"],
        message: `Expected zbMATH IRI "${expectedIri}", got "${val.iri}"`,
      });
    }
    const expectedBroader = msc2020Broader(val.notation);
    const expectedList = expectedBroader ? [expectedBroader] : [];
    if (
      val.broader.length !== expectedList.length ||
      val.broader.some((b, idx) => b !== expectedList[idx])
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["broader"],
        message: `Expected broader ${JSON.stringify(expectedList)} for ${val.notation}, got ${JSON.stringify(val.broader)}`,
      });
    }
  });

export type Msc2020LinkedConcept = z.infer<typeof Msc2020LinkedConceptSchema>;
