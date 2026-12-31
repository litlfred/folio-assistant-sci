<!-- GENERATED from folio-assistant-sci/processes/content/remote-data-access.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Access remote data and record it

> **Generated, and not the authority.** This is `folio-assistant-sci/processes/content/remote-data-access.bpmn` (process `Process_RemoteDataAccess`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

Bring data from a remote authority into the knowledge graph as a checked record: find the terms, fetch (and record the route when it is not the authority), hash, declare the source format and the selection, transform, run the mechanical checks, then the blind round trip, then a narrative a person co

## Begin — A remote dataset is to be quoted (`Start_Remote`)

- Begin here.
- Call `workflow_start` with `process: "Process_RemoteDataAccess"` and the subject this run is about; keep the instance id it returns.
- next: → `Task_Terms` (Find the authority and its terms)

### 1. Find the authority and its terms (`Task_Terms`)

- Who: the `Ingestion agent` lane (role `ingestion-agent`).
- Skill: `remote-data-access`.
- What: Read the publisher's page for terms of reuse and any citation requirement; search the literature and the KG for an entry that already holds the table.
- Record it: `workflow_complete` with `node: "Task_Terms"`.
- next: → `Task_Fetch` (Fetch, and record the route)

### 2. Fetch, and record the route (`Task_Fetch`)

- Who: the `Ingestion agent` lane (role `ingestion-agent`).
- Skill: `remote-data-access`.
- What: Fetch from the authority when reachable.
- Record it: `workflow_complete` with `node: "Task_Fetch"`.
- next: → `Task_Hash` (Hash the bytes)

### 3. Hash the bytes (`Task_Hash`)

- Who: the `Ingestion agent` lane (role `ingestion-agent`).
- Skill: `remote-data-access`.
- What: sha256 and byte count into `integrity`, before any parse.
- Record it: `workflow_complete` with `node: "Task_Hash"`.
- next: → `Task_Declare` (Declare the format and the selection)

### 4. Declare the format and the selection (`Task_Declare`)

- Who: the `Ingestion agent` lane (role `ingestion-agent`).
- Skill: `remote-data-access`.
- What: `format` as a tagged variant with its parser spec (fixed-width layout, sqlite tables, delimiter, sheets); `selection` with its language, statement, expected rows and rationale.
- Record it: `workflow_complete` with `node: "Task_Declare"`.
- next: → `Task_Transform` (Transform to a tabular record)

### 5. Transform to a tabular record (`Task_Transform`)

- Who: the `Ingestion agent` lane (role `ingestion-agent`).
- Skill: `reference-dataset-ingestion`.
- What: Run the ingest script: values as decimal strings, never floats; write values.json, the tabular record, licence.json and the manifest.
- Record it: `workflow_complete` with `node: "Task_Transform"`.
- next: → `Task_Checks` (Run the mechanical checks)

### 6. Run the mechanical checks (`Task_Checks`)

- Who: the `Ingestion agent` lane (role `ingestion-agent`).
- Skill: `remote-data-access`.
- What: Hash matches, re-run reproduces the record, row count matches the selection, terms recorded, record validates, no float in any value.
- Record it: `workflow_complete` with `node: "Task_Checks"`.
- next: → `GW_Checks` (All checks ran and passed?)

### Decide — All checks ran and passed? (`GW_Checks`)

- Call `workflow_complete` with `node: "GW_Checks"` and `outcome` set to the label that holds:
  - «yes» → `Call_Blind` (Blind round trip)
  - «no: fix at the producer» → `Task_Transform` (Transform to a tabular record)

### 7. Blind round trip (`Call_Blind`)

- Who: the `Blind checker` lane (role `blind-checker`).
- What: A party that did not write the record reconstructs the selection and values from the record alone; a third compares that with the intent.
- A subprocess (`Process_BlindRoundTrip`): `workflow_next` reports its own steps; complete those — this call activity itself is not completable.
- next: → `Task_Narrative` (Draft the narrative)

### 8. Draft the narrative (`Task_Narrative`)

- Who: the `Ingestion agent` lane (role `ingestion-agent`).
- Skill: `remote-data-access`.
- What: What the data is about, as a `draft` narrative drafted by the agent.
- Record it: `workflow_complete` with `node: "Task_Narrative"`.
- next: → `Task_Confirm` (Confirm or reject the narrative)

### 9. Confirm or reject the narrative (`Task_Confirm`)

- Who: the `Editor` lane (role `editor`).
- What: A person accepts or rejects the draft; an agent cannot confirm its own.
- Record it: `workflow_complete` with `node: "Task_Confirm"`.
- next: → `End_Entry` (Entry current)

## Done — Entry current (`End_Entry`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.
