# Lean volume QA page — redesign intent

## Covers

- Page: `<site>/en/qa/` (all volumes) and `<site>/en/qa/<volume>.html`, written by `scripts/lean-volume-qa.ts`.
- Presentation only. The checks, their ids, severities and the `lean-volume-qa/v1` JSON are unchanged.

## As-is (owner, 2026-12-04: "ugly page — needs redesign")

1. The check list is one run-on paragraph of 20 ids.
2. The volume × check matrix uses rotated column headers, hard to read.
3. Findings are one flat list of ~336 rows with full repository paths.

## Who it is for, and what they need to do

- **Reader:** the owner, or an agent draining QA findings for one volume.
- **Tasks:** see in five seconds whether a volume passes and where the work is; open one area; fix a finding by following its file link; see what still needs a hand check.

## What every candidate must show

- one status line: pass/fail, problems to fix, suggestions (advisory), manual checks, build commit
- at most five named groups (Miller's law), each with a count and a pass/fix status in words, not only colour
- every check's one-line meaning beside its name
- short file names, full path on hover and as the link
- direct labels, no rotated headers; usable at 390 px
- the six site-chrome checks as a hand checklist
- an all-volumes page sorted by problems to fix

## Groups

| Group | Checks |
|---|---|
| Sources and citations | no-source, bare-citation, site-bibliography, literature-for-result (advisory) |
| Provenance and glossary | provenance, glossary-term |
| Links | cross-volume-link, volume-cross-reference, lean-only-link |
| Structure and narrative | stub-chapter, narrative-flow, duplicate-heading, blank-subject, site-toc-markers |
| Site chrome (by hand) | rail-heading, header-and-chrome, one-icon-panel, sidebar-matches-volume, lean-viewer-theme, stale-preview |

## Candidates

- **A — by check** (`candidate-a-by-check.html`): summary cards, then group → check → findings, each check with a by-chapter count line.
- **B — by chapter** (`candidate-b-by-chapter.html`): summary cards, a chapter table with bars and one column per group, then findings per chapter grouped by check.
- **Shared** (`all-volumes.html`): the 26-volume dashboard both candidates link to.

Data: the real `mathlib-algebra` and `summary.json` output of the 2026-12-04 build. Screenshots at 1280×800 and 390×844 are in `checks/`. Choice: the owner's, recorded in `reviews/`.
