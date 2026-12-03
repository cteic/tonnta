Feature: Surf hero chips

  Scenario: The chips show waves with period and wind with its short state
    Given a 1.4 m sea at 6 s with 27 km/h cross-off wind
    When I build the surf chips
    Then the chips read "1.4m" "@ 6s" and "27" "km/h x-off"

  Scenario: Cross-shore wind is shortened to fit a chip
    Given a 0.8 m sea at 9 s with 15 km/h cross wind
    When I build the surf chips
    Then the wind chip label is "km/h cross"
