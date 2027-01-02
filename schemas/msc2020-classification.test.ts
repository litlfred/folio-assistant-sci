import { describe, expect, test } from "bun:test";
import {
  MSC2020_TOP_CLASSES,
  MSC2020_ZBMATH_IRI_BASE,
  Msc2020ClassificationAssignmentSchema,
  Msc2020CodeSchema,
  Msc2020LinkedConceptSchema,
  isMsc2020Code,
  msc2020Ancestors,
  msc2020Broader,
  msc2020Iri,
  msc2020Level,
} from "./msc2020-classification.ts";

describe("msc2020-classification", () => {
  test("topClassInventoryMatchesZbMathOpen", () => {
    expect(MSC2020_TOP_CLASSES.length).toBe(63);
    expect(new Set(MSC2020_TOP_CLASSES).size).toBe(63);
    // Spot-check real classes and non-existent gaps (02, 04, 50, 99).
    expect(isMsc2020Code("00-XX")).toBe(true);
    expect(isMsc2020Code("81-XX")).toBe(true);
    expect(isMsc2020Code("97-XX")).toBe(true);
    expect(isMsc2020Code("02-XX")).toBe(false);
    expect(isMsc2020Code("04-XX")).toBe(false);
    expect(isMsc2020Code("50-XX")).toBe(false);
    expect(isMsc2020Code("99-XX")).toBe(false);
  });

  test("levelsAndBroaderHierarchyAreExact", () => {
    expect(msc2020Level("81-XX")).toBe(1);
    expect(msc2020Broader("81-XX")).toBeNull();
    expect(msc2020Ancestors("81-XX")).toEqual([]);

    expect(msc2020Level("81-02")).toBe(2);
    expect(msc2020Broader("81-02")).toBe("81-XX");
    expect(msc2020Ancestors("81-02")).toEqual(["81-XX"]);

    expect(msc2020Level("81Txx")).toBe(2);
    expect(msc2020Broader("81Txx")).toBe("81-XX");
    expect(msc2020Ancestors("81Txx")).toEqual(["81-XX"]);

    expect(msc2020Level("81T13")).toBe(3);
    expect(msc2020Broader("81T13")).toBe("81Txx");
    expect(msc2020Ancestors("81T13")).toEqual(["81Txx", "81-XX"]);

    expect(msc2020Iri("14H40")).toBe(`${MSC2020_ZBMATH_IRI_BASE}14H40`);
  });

  test("rejectsMalformedOrUnknownCodes", () => {
    for (const bad of ["", "81", "81T", "81t13", "81TXX", "81-xx", "99A01", "81T130", "QA1"]) {
      expect(isMsc2020Code(bad)).toBe(false);
      expect(() => Msc2020CodeSchema.parse(bad)).toThrow();
    }
  });

  test("assignmentSchemaRejectsDuplicateCodes", () => {
    const ok = Msc2020ClassificationAssignmentSchema.parse({
      primary: "81T13",
      secondary: ["17B37", "57K14"],
    });
    expect(ok.primary).toBe("81T13");
    expect(ok.secondary).toEqual(["17B37", "57K14"]);

    expect(() =>
      Msc2020ClassificationAssignmentSchema.parse({
        primary: "81T13",
        secondary: ["81T13"],
      }),
    ).toThrow(/Duplicate MSC2020 code/);

    expect(() =>
      Msc2020ClassificationAssignmentSchema.parse({
        primary: "81T13",
        secondary: ["17B37", "17B37"],
      }),
    ).toThrow(/Duplicate MSC2020 code/);
  });

  test("linkedConceptSchemaEnforcesIriAndBroaderConsistency", () => {
    const sha = "a".repeat(64);
    const leaf = Msc2020LinkedConceptSchema.parse({
      iri: "https://api.zbmath.org/v1/classification/81T13",
      notation: "81T13",
      label: "Yang-Mills and other gauge theories in quantum field theory",
      types: ["skos:Concept"],
      broader: ["81Txx"],
      status: "current",
      record: { file: "msc2020/81.json", sha256: sha },
    });
    expect(leaf.notation).toBe("81T13");

    const root = Msc2020LinkedConceptSchema.parse({
      iri: "https://api.zbmath.org/v1/classification/81-XX",
      notation: "81-XX",
      label: "Quantum theory",
      types: ["skos:Concept"],
      broader: [],
      status: "current",
      record: { file: "msc2020/81.json", sha256: sha },
    });
    expect(root.broader).toEqual([]);

    expect(() =>
      Msc2020LinkedConceptSchema.parse({
        iri: "https://api.zbmath.org/v1/classification/81T99",
        notation: "81T13",
        label: "Mismatched IRI",
        types: ["skos:Concept"],
        broader: ["81Txx"],
        status: "current",
        record: { file: "msc2020/81.json", sha256: sha },
      }),
    ).toThrow(/Expected zbMATH IRI/);

    expect(() =>
      Msc2020LinkedConceptSchema.parse({
        iri: "https://api.zbmath.org/v1/classification/81T13",
        notation: "81T13",
        label: "Wrong broader parent",
        types: ["skos:Concept"],
        broader: ["81-XX"],
        status: "current",
        record: { file: "msc2020/81.json", sha256: sha },
      }),
    ).toThrow(/Expected broader/);
  });
});
