Feature: The worker serves each spot's forecast from its cache

  Scenario: The first request fetches Open-Meteo and the next is served from the cache
    Given Open-Meteo answers for Donabate
    When the app asks for Donabate's forecast twice in the same hour
    Then both answers carry Donabate's hours
    And Open-Meteo is asked only once
    And the answer may be reused for 5 minutes

  Scenario: An unknown spot is not found
    When the app asks for the forecast of spot "atlantis"
    Then the worker answers 404

  Scenario: Open-Meteo being down is a 502 that nobody caches
    Given Open-Meteo is down
    When the app asks for Donabate's forecast
    Then the worker answers 502 with no-store

  Scenario: An answer older than 15 minutes is fetched again
    Given Open-Meteo answers for Donabate
    And the cache still holds an answer read 20 minutes ago
    When the app asks for Donabate's forecast
    Then Open-Meteo is asked again
    And the answer says when it was read

  Scenario: An old answer is not served when Open-Meteo is down
    Given the cache still holds an answer read 20 minutes ago
    And Open-Meteo is down
    When the app asks for Donabate's forecast
    Then the worker answers 502 with no-store
    And Open-Meteo was asked once for waves and once for wind

  Scenario: Swell and wind waves pass through the cache
    Given Open-Meteo answers for Donabate with swell and wind waves
    When the app asks for Donabate's forecast twice in the same hour
    Then both answers carry the primary swell, the secondary swell and the wind waves
    And Open-Meteo is asked only once

  Scenario: Open-Meteo refusing the components costs one more request
    Given Open-Meteo refuses swell and wind waves for Donabate
    When the app asks for Donabate's forecast twice in the same hour
    Then both answers carry Donabate's hours with no components
    And Open-Meteo was asked twice for waves and once for wind
