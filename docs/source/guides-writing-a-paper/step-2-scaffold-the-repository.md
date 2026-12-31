You do **not** write these repository or manifest files by hand. After you
approve the plan in Step 1, **the agent** creates the entire repository layout
for you: `index.config.json`, the paper and chapter manifests, the typed block
scaffolds (including a separate `proof` block linked to the proposition), the
generated `.jsonld` knowledge-graph nodes, the GitHub Pages workflow, and the
Lean 4 Lake package under `folio/even-integers/lean/`.

**What you check:** skim the agent's summary of the created structure (chapter
and section titles, reading order, and which claims are marked formal) and tell
the agent if you want anything renamed, split, or reordered before drafting.

<details markdown="1"><summary><strong>Do it yourself — scaffold the repository manually</strong></summary>

The agent creates the following directory tree:

```text
even-integers-note/
├── index.config.json
├── even-integers.json
├── .github/workflows/site-publish.yml
└── folio/
    ├── schema/
    │   └── builders.ts                         # re-exports core + mathpaper builders
    └── even-integers/
        ├── even-integers.ts                    # paper(...) manifest
        ├── even-integers.jsonld                # generated paper KG node
        ├── lean/
        │   ├── lakefile.toml                   # package "even-integers", [[lean_lib]] "EvenIntegers"
        │   ├── lean-toolchain
        │   ├── EvenIntegers.lean
        │   └── EvenIntegers/
        │       └── Parity.lean                 # EvenIntegers.IsEven & EvenIntegers.sum_of_evens
        └── parity/
            ├── parity.ts                       # chapter(...) + section(...) manifest
            ├── parity.jsonld                   # generated chapter KG node
            ├── intro.ts
            ├── intro.md
            ├── intro.jsonld
            ├── even-integer.ts
            ├── even-integer.md
            ├── even-integer.jsonld
            ├── sum-of-evens.ts                 # proposition(...) statement manifest
            ├── sum-of-evens.md                 # proposition statement only
            ├── sum-of-evens.jsonld
            ├── sum-of-evens-proof.ts           # proof({ of: "prop:sum-of-evens", ... })
            ├── sum-of-evens-proof.md           # pure proof narrative (no manual Proof./QED)
            ├── sum-of-evens-proof.jsonld
            ├── six-plus-ten.ts
            ├── six-plus-ten.md
            └── six-plus-ten.jsonld
```

Every `.ts` manifest the agent writes is validated at runtime by Zod against
`PaperSchema`, `ChapterSchema`, `SectionSchema`, and the
[block-kinds vocabulary]({{ '/en/cat-harness/block-kinds/' | relative_url }}).
First, the paper and chapter manifests declare the exact reading order — **a
block renders on the website and in the LaTeX PDF if and only if a section's
`blocks[]` array lists its file stem** (chapters and sections carry typed
`label: "chap:..."` and `label: "sec:..."` identifiers, never `id:`):

```ts
// folio/even-integers/even-integers.ts
import { chapterRef, paper } from "../schema/builders.ts";

export default paper({
  title: "A First Note on Even Integers",
  authors: ["Example Math Student"],
  date: "2026-12-16",
  abstract:
    "We define even integers over $\\mathbb{Z}$ and verify in narrative prose and Lean 4 that even integers are closed under addition.",
  chapters: [chapterRef({ dir: "parity" })],
});
```

```ts
// folio/even-integers/parity/parity.ts
import { chapter, section } from "../../schema/builders.ts";

export default chapter({
  number: 1,
  title: "Parity of Integers",
  label: "chap:parity",
  sections: [
    section({
      title: "Closure under addition",
      label: "sec:closure-under-addition",
      lead: true,
      blocks: [
        "intro",
        "even-integer",
        "sum-of-evens",
        "sum-of-evens-proof",
        "six-plus-ten",
      ],
    }),
  ],
});
```

Next, each block's `.ts` manifest wires the knowledge graph explicitly —
glossary terms (`defines[]`), forward/reverse proof links
(`proofs: ["prf:sum-of-evens"]` ↔ `of: "prop:sum-of-evens"`), illustration links
(`examples[]` ↔ `interprets:`), editorial dependencies (`uses[]`), and
package-qualified Lean 4 declaration URIs (`"<package>:<Namespace.Decl>"`):

```ts
// folio/even-integers/parity/intro.ts
import { prose } from "../../schema/builders.ts";

export default prose({
  label: "intro-parity",
  title: "Overview",
  meta: { position: "opening" },
});
```

```ts
// folio/even-integers/parity/even-integer.ts
import { definition } from "../../schema/builders.ts";

export default definition({
  label: "def:even-integer",
  title: "Even integer",
  defines: ["even-integer"],
  examples: ["ex:six-plus-ten"],
  lean: {
    ref: "even-integers:EvenIntegers.IsEven",
    sorryFree: true,
    validation: "leanok",
  },
});
```

```ts
// folio/even-integers/parity/sum-of-evens.ts
import { proposition } from "../../schema/builders.ts";

export default proposition({
  label: "prop:sum-of-evens",
  title: "Sum of two even integers is even",
  uses: ["def:even-integer"],
  proofs: ["prf:sum-of-evens"],
  examples: ["ex:six-plus-ten"],
  lean: {
    ref: "even-integers:EvenIntegers.sum_of_evens",
    sorryFree: true,
    validation: "leanok",
  },
});
```

```ts
// folio/even-integers/parity/sum-of-evens-proof.ts
import { proof } from "../../schema/builders.ts";

export default proof({
  label: "prf:sum-of-evens",
  of: "prop:sum-of-evens",
  title: "Proof of Proposition 1",
  uses: ["prop:sum-of-evens", "def:even-integer"],
  lean: {
    ref: "even-integers:EvenIntegers.sum_of_evens",
    sorryFree: true,
    validation: "leanok",
  },
});
```

```ts
// folio/even-integers/parity/six-plus-ten.ts
import { example } from "../../schema/builders.ts";

export default example({
  label: "ex:six-plus-ten",
  title: "Closure check on 6 + 10 = 16",
  interprets: "prop:sum-of-evens",
  uses: ["def:even-integer", "prop:sum-of-evens"],
});
```

</details>
