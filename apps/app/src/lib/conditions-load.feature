Feature: The surf screen loads without waiting on slow side sources

  Scenario: The native app never asks the EPA for bathing-water status
    Given the forecast and tides answer at once
    When the outlook loads without the water-quality check
    Then the EPA is never asked
    And the forecast is ready

  Scenario: Slow tide predictions do not hold the forecast
    Given the forecast answers at once but the tide predictions never answer
    When the outlook loads and 10 seconds pass
    Then the forecast is ready with no tides

  Scenario: The website still checks bathing water
    Given the forecast and tides answer at once
    When the outlook loads with the water-quality check
    Then the EPA is asked for Donabate's beach
