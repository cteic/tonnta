Feature: Swell and wind waves are kept apart from the combined sea

  Scenario: A complete answer keeps every component beside the combined sea
    Given Open-Meteo answers with primary swell, secondary swell and wind waves for every hour
    When the forecast is read with components
    Then every hour keeps its combined wave height, period and direction
    And every hour has a primary swell, a secondary swell and wind waves of their own

  Scenario: A partial answer keeps only the values the provider sent
    Given Open-Meteo answers with gaps in the components and no wind-wave period
    When the forecast is read with components
    Then every hour keeps its combined wave height, period and direction
    And each component holds only the values that were sent
    And no wind-wave period is made up

  Scenario: An answer without components gives the combined sea alone
    Given Open-Meteo answers with the combined sea only
    When the forecast is read with components
    Then every hour keeps its combined wave height, period and direction
    And no hour has a primary swell, a secondary swell or wind waves

  Scenario: A provider that refuses the components is asked once more without them
    Given Open-Meteo refuses the component fields
    When the forecast is read with components
    Then every hour keeps its combined wave height, period and direction
    And Open-Meteo's marine forecast was asked twice, the second time without components

  Scenario: A worker answer read ten minutes ago carries its components and its read time
    Given the worker's answer was read from Open-Meteo at 11:55
    When the app fetches it at 12:05
    Then the hour has its primary swell, secondary swell and wind waves
    And the forecast is marked as read at 11:55, not 12:05

  Scenario: A stale worker answer is refused
    Given the worker's answer was read from Open-Meteo at 11:55
    When the app fetches it at 13:10
    Then fetching the forecast from the worker throws "Forecast proxy: stale payload"

  Scenario: A worker answer with no real read time is refused
    Given the worker's answer says it was read at "yesterday"
    Then reading it gives nothing
