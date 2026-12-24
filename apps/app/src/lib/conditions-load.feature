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

  Scenario: The worker's forecast is used when it answers
    Given the worker has the forecast
    When the outlook loads
    Then the forecast comes from the worker
    And the forecast is dated when the worker read it, not when the phone asked

  Scenario: The worker fails, so the app asks Open-Meteo itself
    Given the worker answers with an error
    When the outlook loads
    Then the forecast comes from Open-Meteo
    And the forecast is dated now
