The agent scaffolds the repository layout: `index.config.json`, the paper and
chapter manifests under `folio/even-integers/`, the `.ts` + `.md` + `.lean`
block triples, and the Lean 4 package under `lean/`:

```text
even-integers-note/
├── index.config.json
├── even-integers.json
├── .github/workflows/site-publish.yml
├── lean/
│   ├── lakefile.toml
│   ├── lean-toolchain
│   └── EvenIntegers/
│       └── Parity.lean
└── folio/
    ├── schema/
    │   └── builders.ts
    └── even-integers/
        ├── even-integers.ts              # paper(...) manifest
        └── parity/
            ├── parity.ts                 # chapter(...) manifest
            ├── intro.ts
            ├── intro.md
            ├── even-integer.ts
            ├── even-integer.md
            ├── even-integer.lean
            ├── sum-of-evens.ts
            ├── sum-of-evens.md
            ├── sum-of-evens.lean
            ├── six-plus-ten.ts
            └── six-plus-ten.md
```

Every block's `.ts` manifest is validated by Zod against the
[block-kinds vocabulary]({{ '/en/cat-harness/block-kinds/' | relative_url }}).
Notice how `even-integer.ts` and `sum-of-evens.ts` declare their formal Lean 4
references and explicit editorial dependencies (`uses[]`):

```ts
// folio/even-integers/parity/even-integer.ts
import { definition } from "../../schema/builders.ts";

export default definition({
  label: "def:even-integer",
  title: "Even integer",
  lean: { ref: "EvenIntegers.IsEven" },
});
```

```ts
// folio/even-integers/parity/sum-of-evens.ts
import { proposition } from "../../schema/builders.ts";

export default proposition({
  label: "prop:sum-of-evens",
  title: "Sum of two even integers is even",
  uses: ["def:even-integer"],
  lean: { ref: "EvenIntegers.sum_of_evens" },
});
```

And the paper + chapter manifests list the chapters and sections in exact
reading order — **a block appears in the rendered website and PDF if and only if
a chapter section's `blocks[]` array names it**:

```ts
// folio/even-integers/parity/parity.ts
import { chapter, section } from "../../schema/builders.ts";

export default chapter({
  id: "parity",
  title: "Parity of Integers",
  sections: [
    section({
      id: "closure-under-addition",
      title: "Closure under addition",
      blocks: ["intro", "even-integer", "sum-of-evens", "six-plus-ten"],
    }),
  ],
});
```
