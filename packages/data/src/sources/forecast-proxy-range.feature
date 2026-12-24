Feature: The worker's forecast obeys the same range rules as Open-Meteo's

  Scenario: An hour with out-of-range readings is dropped
    Given a payload with one good hour and one hour of 2 m below zero at -5 s from 900 degrees in a -40 km/h wind
    Then only the good hour is kept

  Scenario Outline: One impossible reading drops the hour
    Given a worker hour whose <field> is <value>
    Then the hour is not read

    Examples:
      | field            | value |
      | waveHeightM      | -2    |
      | wavePeriodS      | -5    |
      | wavePeriodS      | 0     |
      | waveDirectionDeg | 900   |
      | windSpeedKmh     | -40   |
      | windGustKmh      | -1    |
      | windDirectionDeg | 720   |

  Scenario: A payload with only out-of-range hours gives nothing
    Given a payload whose only hour has a wave height of -2 m
    Then reading it as Donabate's gives nothing

  Scenario: A 0.5 m sea at 3 s from the worker is kept as it is
    Given a worker hour of 0.5 m at 3 s
    Then the hour is read with 0.5 m and 3 s

  Scenario: A 0.5 m sea at 3 s from Open-Meteo is kept as it is
    Given Open-Meteo answers with 0.5 m at 3 s for one hour
    When the forecast is read from Open-Meteo
    Then the hour is read with 0.5 m and 3 s
