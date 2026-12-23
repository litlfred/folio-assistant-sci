/**
 * The `lean.ref` grammar and the registry of Lean packages a folio declares.
 *
 * Lean is this layer's vocabulary, so this module is where every reader above
 * and inside this layer takes it from (owner, 2026-09-27: "f-a-sci should have
 * schemas for math/science papers"). The code still sits in cat-harness-tools
 * and is passed through here, because the registry is one piece of state: two
 * copies would let a folio configure one and a checker read the other, empty.
 * It moves into this file once cat-harness-tools and folio-assistant-core no
 * longer import it.
 *
 * @module folio-assistant-sci/schemas/lean-packages
 * @graphNode schema
 */
export * from "@litlfred/cat-harness-tools/schemas/lean-packages.ts";
