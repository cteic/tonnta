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
