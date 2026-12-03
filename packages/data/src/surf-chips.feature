Feature: Surf hero chips

  Scenario: The chips show waves with period and wind with its short state
    Given a 1.4 m sea at 6 s with 27 km/h cross-off wind
    When I build the surf chips
    Then the chips read "1.4m" "@ 6s" and "27" "km/h x-off"

  Scenario: Cross-shore wind is shortened to fit a chip
    Given a 0.8 m sea at 9 s with 15 km/h cross wind
    When I build the surf chips
    Then the wind chip label is "km/h cross"

  Scenario: The buoy chip shows a recent offshore reading
    Given the M5 buoy reads 1.23 m waves
    When I build the buoy chip
    Then the chip reads "1.23 m" "M5 buoy"

  Scenario: No buoy chip for old, future or invalid observation times
    Given the M5 buoy reads 1.23 m waves
    When I compare the observation time to the current clock
    Then the chip only appears for a valid observation up to three hours old

  Scenario: No buoy chip when the buoy reports no waves
    Given the M5 buoy reports wind but no waves
    When I build the buoy chip
    Then there is no chip

  Scenario: The tide chip shows the next turn in the spot's clock
    Given tides of low at 06:10 UTC and high at 12:25 UTC
    And it is 09:00 UTC
    When I build the tide chip for the next tide
    Then the chip label is "high tide"
    And the chip value is the spot's clock time of the high tide

  Scenario: No tide chip once every listed tide has passed
    Given tides of low at 06:10 UTC and high at 12:25 UTC
    And it is 13:00 UTC
    When I build the tide chip for the next tide
    Then there is no chip
