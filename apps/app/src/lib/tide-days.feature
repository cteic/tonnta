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

  Scenario: Modelled stations say so
    Then "Lahinch_MODELLED" reads "Lahinch (modelled)"
    And "Union_Hall" reads "Union Hall"
