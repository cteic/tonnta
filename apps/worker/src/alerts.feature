Feature: Choosing the forecast hour an alert states

  Scenario: The alert names the first hour that meets the limits
    Given a matching hour this afternoon and a bigger one tomorrow morning
    When the alert check runs at noon with limits of 0.5m waves and 25km/h wind
    Then it names the afternoon hour

  Scenario: An hour already under way is still named
    Given matching hours from nine this morning
    When the alert check runs at noon with limits of 0.5m waves and 25km/h wind
    Then it names the noon hour

  Scenario: An hour outside a limit is not named
    Given an hour below the wave limit and an hour above the wind limit
    When the alert check runs at noon with limits of 0.5m waves and 25km/h wind
    Then it names nothing

  Scenario: An hour in the dark is not named
    Given a matching hour after sunset tonight
    When the alert check runs at noon with limits of 0.5m waves and 25km/h wind
    Then it names nothing

  Scenario: An hour more than a day away is not named
    Given a matching hour the day after tomorrow
    When the alert check runs at noon with limits of 0.5m waves and 25km/h wind
    Then it names nothing

  Scenario: An hour with a missing wave or wind value is not named
    Given an hour with no wave height and an hour with no wind speed
    When the alert check runs at noon with limits of 0 m waves and 100km/h wind
    Then it names nothing

  Scenario: Each subscriber's own limits pick the hour
    Given a 0.6m hour at one and a 1.2m hour at four
    Then a subscriber asking for 0.5m is named the one o'clock hour
    And a subscriber asking for 1.0m is named the four o'clock hour

  Scenario: The alert states the forecast and no verdict
    Given a 1.2m hour at 9s with a 12km/h west-south-west wind on Thursday morning
    When the alert text is written
    Then the title is the spot and its local day and time
    And the body states the waves and wind and says it is not advice
    And the text has no verdict, recommendation or board

  Scenario: A missing value in the alert text reads Unknown
    Given a matching hour with no wave period
    When the alert text is written
    Then the body says the period is Unknown

  Scenario: Tapping the alert opens that beach's page
    Then a Donabate alert opens the home page
    And a Rossnowlagh alert opens the Rossnowlagh page

  Scenario: Unsubscribing needs only the endpoint
    Then a body with only an endpoint is accepted and a body without one is rejected

  Scenario: A subscriber is not alerted twice for an hour announced a day ahead
    Given a subscriber alerted 13 hours ago
    Then they are still cooling down
    And a subscriber alerted 25 hours ago is not

  Scenario: Only push service endpoints can subscribe
    Then an https push service endpoint is accepted
    And an http endpoint, any other host and a malformed URL are rejected
