Feature: Reading the worker's forecast

  Scenario: A well-formed payload gives the spot's hours
    Given the worker answers with two good hours for Donabate
    When the app fetches Donabate's forecast from the worker
    Then it asks the worker for spot "donabate"
    And it gets both hours, sea temperature included

  Scenario: Malformed hours are dropped, not trusted
    Given a payload with one good hour and one hour missing its wave height
    Then only the good hour is kept

  Scenario: Hours without a real UTC time are dropped
    Given a payload with one good hour and hours timed "not-a-date", "2026-02-30T12:00:00Z" and "2026-12-09T12:00:00"
    Then only the correctly timed hour is kept

  Scenario: A payload for another spot is refused
    Given a payload for Lahinch
    Then reading it as Donabate's gives nothing

  Scenario: A worker error throws so the app can fall back
    Given the worker answers with HTTP 502
    Then fetching the forecast from the worker throws "Forecast proxy: HTTP 502"

  Scenario: A worker that never answers is abandoned
    Given the worker never answers
    When 10 seconds pass
    Then fetching the forecast from the worker throws
