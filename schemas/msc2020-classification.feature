Feature: MSC2020 linked-classification schema, grammar, and hierarchy

  @test:schemas/msc2020-classification.test.ts::msc2020-classification::topClassInventoryMatchesZbMathOpen
  Scenario: the 63 two-digit top-level MSC2020 classes match zbMATH Open and reject unused prefixes
    Then MSC2020_TOP_CLASSES has 63 unique two-digit classes
    And valid top-level codes 00-XX, 81-XX and 97-XX pass while unused prefixes 02-XX, 04-XX, 50-XX and 99-XX fail

  @test:schemas/msc2020-classification.test.ts::msc2020-classification::levelsAndBroaderHierarchyAreExact
  Scenario: msc2020Level, msc2020Broader, msc2020Ancestors and msc2020Iri resolve all three levels
    Then 81-XX is level 1 with no parent
    And 81-02 and 81Txx are level 2 with parent 81-XX
    And 81T13 is level 3 with ancestor chain 81Txx -> 81-XX
    And msc2020Iri mints the canonical zbMATH Open classification URL

  @test:schemas/msc2020-classification.test.ts::msc2020-classification::rejectsMalformedOrUnknownCodes
  Scenario: malformed codes, lowercase class letters, LCC codes and non-existent prefixes are refused
    Then Msc2020CodeSchema throws on empty, truncated, wrong-case, LCC, or unknown-prefix strings

  @test:schemas/msc2020-classification.test.ts::msc2020-classification::assignmentSchemaRejectsDuplicateCodes
  Scenario: an asset MSC2020 assignment accepts distinct primary and secondary codes and refuses duplicates
    Then distinct primary and secondary codes parse cleanly
    And repeating primary in secondary or duplicating a secondary code throws

  @test:schemas/msc2020-classification.test.ts::msc2020-classification::linkedConceptSchemaEnforcesIriAndBroaderConsistency
  Scenario: Msc2020LinkedConceptSchema validates folio-linked-classification/v1 nodes with IRI and broader checks
    Then consistent root and leaf zbMATH Open concept nodes parse cleanly
    And a mismatched zbMATH IRI or wrong broader parent throws
