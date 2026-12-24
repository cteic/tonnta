Feature: The worker does not serve out-of-range hours from its cache

  Scenario: An out-of-range hour in the cache is left out of the answer
    Given the cache holds Donabate's forecast with one good hour and one hour of -2 m waves
    When the app asks for Donabate's forecast
    Then the answer carries only the good hour
    And Open-Meteo is not asked

  Scenario: A cached forecast with only out-of-range hours is fetched again
    Given the cache holds Donabate's forecast with only an hour of -2 m waves
    And Open-Meteo answers for Donabate
    When the app asks for Donabate's forecast
    Then the answer carries Open-Meteo's hours
    And no hour in the answer has a wave height below zero
