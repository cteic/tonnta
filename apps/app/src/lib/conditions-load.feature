Feature: The surf screen loads without waiting on slow side sources

  Scenario: The native app does not wait for the EPA
    Given the forecast and tides answer at once but the EPA never answers
    When the outlook loads on a phone
    Then the forecast is ready

  Scenario: Slow tide predictions do not hold the forecast
    Given the forecast answers at once but the tide predictions never answer
    When the outlook loads and 10 seconds pass
    Then the forecast is ready with no tides
    And the tide request is cancelled

  Scenario: The website still checks bathing water
    Given the EPA has a bathing restriction at Donabate
    When the outlook loads on the website
    Then the outlook shows the restriction
