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

## Revision 2 (owner, 2026-12-04): one shared page for every QA report

Owner: combine A and B with a switch between two views; every finding expands, loaded on demand, into a panel saying what failed, where, which test and its source, which report, all linked; "not just lean, all QA reports"; link source content, test and QA report so a fix can start in the SDLC and content-authoring processes, and link the skill, tool and schema I/O contract.

### Shared data shape (reuses `kg-qa/v1`, no new schema)

The page reads `KgQaReportSchema` / `KgFindingSchema` (cat-harness-tools `schemas/sdlc/kg-qa.ts`): subject, source hash, `criteria[check].result` and `findings[{where, detail}]`, severity on the criterion definition. Three optional finding fields are to be proposed there: `source` (test tool + skill), `run` (report path, commit, time, log), `fix` (hint, process, skill). Each report adds a small adapter that maps its own output onto that shape, plus its group list (3-5 groups by what the reader must do) and its grouping axes.

### The page

- status line: pass/fail, failures, warnings, suggestions, delta since last run, run
- one row per group with a bar on a common scale, suggestions beside
- switch: "by <axis>" (chapter, volume, file, owner, …) and "by check"
- buckets open into checks, checks into findings, sorted fail → warn → suggestion
- a finding opens a detail panel: What failed · Source content (rendered, source, edit) · Test (check id, tool, skill, re-run) · QA report (file, run, raw entry, log, contract) · Fix in (process, skill, open a bean) · How to fix · History
- checked-by-hand items as a checklist

Mockups from real data: `shared-lean-volume.by-{chapter,check}.html` (mathlib-algebra) and `shared-qou-block-qa.by-{chapter,check}.html` (all qou qa-sweep sidecars).

### Reports that would adopt it (from the Miller's-law thread's list, bean folio-assistant-k7rq)

| Report | Repo, process | Groups | Axes |
|---|---|---|---|
| Lean volume QA (first adopter) | folio-assistant-sci `scripts/lean-volume-qa.ts`, `processes/content/lean-docs-publish.bpmn` | sources, provenance, links, structure (+ by hand) | chapter, check; volume on the index |
| Block QA (qa-sweep sidecars) | cat-harness `sdlc/processes/qa-publish.bpmn`, `qa-report-signing.bpmn` | prose and voice, proofs and Lean, structure and links, compute and fitting | chapter, check |
| Test report | cat-harness `sdlc/processes/test-plan-execution.bpmn` | by suite outcome | suite, test |
| Lint counts | cat-harness `sdlc/processes/code-quality-gates.bpmn` | by rule family | file, rule |
| Locale QA | cat-harness `library/processes/multi-locale-translation.bpmn`, `translation-refresh.bpmn` | missing, stale, wrong | locale, check |
| CI health, repo health | cat-harness `sdlc/processes/ci-health-watch.bpmn`, `repository-health-watch.bpmn` | failing, flaky, never run | workflow, check |
| IRIS CDN runs | who-iris `processes/iris-cdn-nightly.bpmn`, `iris-cdn-initial-load.bpmn` | fetch, parse, publish | collection, check |
| FHIR IG cone report | fhir-harness `collab/processes/content/ig-incremental-build.bpmn` | errors, warnings, info | resource, check |
| Editing HCI findings | folio-assistant-core `collab/processes/content/editing-hci-validation.bpmn` | by task stage | screen, check |
| qou precision and accuracy gates | qou `scripts/precision-gates.sh`, dashboards | precision, accuracy, conventions | observable, gate |

Long flat indexes (swarm scoreboard, bean drain queue, merge conflict report) keep their own layout under the chunk-capacity exemption marker. Rules followed: cat-harness `skills/ui/ui-core/chunk-capacity.md` §QA reports.

Owner, 08:15: long lists get "show more". Every list shows its first page (5 findings, 3 checks, 10-12 buckets) and a "Show N more" button that loads the next page in place, with "k of n shown" beside it.
