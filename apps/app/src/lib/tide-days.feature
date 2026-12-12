Feature: Tide times for the chosen spot

  Scenario: Highs and lows are grouped into today and tomorrow
    Given the tide predictions for Donabate on 9 December 2026
    When the tide days are built at 10:30 Irish time
    Then today lists the 04:58 high, 11:12 low, 17:20 high and 23:31 low
    And tomorrow lists its four turns
    And turns after tomorrow are left out

  Scenario: Turns that have passed are marked
    Given the tide predictions for Donabate on 9 December 2026
    When the tide days are built at 10:30 Irish time
    Then the 04:58 high is marked as past
    And the 11:12 low is not

  Scenario: Heights are signed against mean sea level
    Then 1.94 m reads "+1.9 m"
    And -1.86 m reads "−1.9 m"
    And 0.02 m reads "0.0 m"

  Scenario: Station IDs read as place names
    Then "Union_Hall" reads "Union Hall"
    And "Skerries" reads "Skerries"

  Scenario: Tomorrow is the next calendar day when the clocks go back
    Given tide predictions for 25 and 26 October 2026
    When the tide days are built at 00:30 Irish time on 25 October
    Then today is 25 October and tomorrow is 26 October
    And tomorrow lists its turn

  Scenario: Tomorrow is the next calendar day when the clocks go forward
    Given tide predictions for 28 and 29 March 2026
    When the tide days are built at 00:30 Irish time on 28 March
    Then today is 28 March and tomorrow is 29 March

  Scenario: A turn reads aloud with its time, height and whether it has passed
    Then a passed high at 04:58 reads "High tide at 04:58, +1.9 m against mean sea level, passed"
    And a coming low at 11:12 reads "Low tide at 11:12, −1.9 m against mean sea level"

  Scenario: The screen says what it is waiting for
    Then a spot without a station shows no predictions
    And predictions not yet loaded show as loading
    And loaded predictions with no turns show as unavailable
    And a failed load with nothing held shows as unavailable
    And loaded turns show the table
