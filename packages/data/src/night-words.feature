Feature: Night screen words

  Scenario: A surf spot after dark gives the sunrise
    Given it is dark at Donabate and sunrise is at 2026-11-30T08:12:00Z
    When I write the surf night words
    Then the heading is "Dark now"
    And the body says it is dark at Donabate and gives the sunrise time

  Scenario: A swim spot after dark says there is no verdict
    Given it is dark at Donabate and sunrise is at 2026-11-30T08:12:00Z
    When I write the swim night words
    Then the heading is "Out of the water"
    And the body says there is no verdict until light and gives the sunrise time

  Scenario: An unknown sunrise is left out
    Given it is dark at Donabate and the sunrise is unknown
    When I write the surf night words
    Then the body is "It is dark at Donabate."
