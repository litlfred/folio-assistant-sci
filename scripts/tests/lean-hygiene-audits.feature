Feature: lean-hygiene-audits — general Lean text audits for carriers, sorries, classical use, and dead pointers

  @test:scripts/tests/lean-hygiene-audits.test.ts::lean-hygiene-audits::pythonSuitePasses
  Scenario: The Python unit test suite exercises all four audits and grades
    Given the synthetic Lean corpus in scripts/lean-hygiene-audits.test.py
    When python3 runs scripts/lean-hygiene-audits.test.py
    Then all four audits find and grade their worked cases and ignore sound declarations

  @test:scripts/tests/lean-hygiene-audits.test.ts::lean-hygiene-audits::emptyDirectoryExitsTwo
  Scenario: Auditing an empty directory exits 2 instead of reporting clean
    Given a temporary directory containing no Lean files
    When lean-hygiene-audits.py runs with --root on that directory
    Then it exits with status 2 and reports that no Lean file was audited

  @test:scripts/tests/lean-hygiene-audits.test.ts::lean-hygiene-audits::singleAuditFilterAndJsonOutput
  Scenario: Filtering to a single audit with --json returns only that audit's findings
    Given a Lean file with both an unconstrained data field and a sorry under classical
    When lean-hygiene-audits.py runs with --audit unconstrained-data-field --json
    Then it exits 0 and emits JSON containing only the unconstrained-data-field finding
