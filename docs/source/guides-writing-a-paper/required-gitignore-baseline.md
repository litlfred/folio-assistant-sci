During scaffolding, the agent automatically writes a standard `.gitignore` baseline so transient scratch state and build caches stay out of git, while keeping your [work-item](https://litlfred.github.io/cat-harness/v0/ns/WorkItem) store (`beans/`) and declared content directories (`folio/`, `lean/`, `library/`, `references/`) tracked.

<details markdown="1"><summary><strong>Do it yourself — inspect or copy the `.gitignore` baseline</strong></summary>

```gitignore
# Agent scratch state — transient tooling state, never repository content.
# Leading slash = root-level only. Keep it (see the note below).
/.agents/
/amalgamated_done/
/amalgamated_input/
/_deprecated/
/scratch/
.claude/worktrees/

# Tooling, Lean build cache, and derived QA working copies
node_modules/
/.lake/build/
/build/
/test/results/

# Python bytecode
__pycache__/
*.py[cod]
```

**Why the leading slashes matter (good to check if you inspect `.gitignore`):**
a `.gitignore` pattern with no internal slash matches at *every* directory
depth, not just the repository root — unanchored, `scratch/` would silently
ignore any nested `folio/**/scratch/` path you meant to track.

Two deliberate exclusions stay tracked in git:

- **`beans/` stays tracked** (when stored on `main`) — this is the repository's
  [work-item](https://litlfred.github.io/cat-harness/v0/ns/WorkItem) store, so
  your cross-session work plan stays visible to every collaborator and agent
  session.
- **Any directory your folio declares as content or intake** (such as `folio/`,
  `lean/`, `library/`, or `references/`) stays tracked in git.

</details>
