Feature: Finding Irish surf spots

  Scenario: Explore the coastline
    Then every listed spot fits on the map and belongs to exactly one marker group

  Scenario: Find a forecast
    Then the forecast filter shows all Irish forecast spots and no guide-only breaks
    And searching is case-insensitive and ignores accents
