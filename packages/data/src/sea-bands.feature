Feature: Sea bands drawn from the conditions

  Scenario: A glassy sea drifts slowly in long low bands
    Given a 0.3 m sea with glassy wind
    When I compute the sea bands
    Then there are 3 bands
    And the front band drifts across in 32.2 seconds
    And the front band is 6.6 units high

  Scenario: An onshore sea is short and fast
    Given a 1.0 m sea with onshore wind
    When I compute the sea bands
    Then the front band repeats every 67.5 units
    And the front band drifts across in 8.4 seconds

  Scenario: A big swell is capped
    Given a 3.0 m sea with offshore wind
    When I compute the sea bands
    Then the front band is 26 units high

  Scenario: The band path closes at the bottom of its box
    Given a 1.0 m sea with offshore wind
    When I draw the front band 440 units wide
    Then the path starts at the band's line and ends closed at the bottom

  Scenario: Every drifting layer loops seamlessly
    Given offshore swell and onshore chop
    When I compare the loop boundaries
    Then each layer travels whole waves at the native speed

  Scenario: The buoy responds to swell
    Given a calm sea, a swell and a missing hour
    When I compare buoy motion
    Then swell drives a bounded bob and missing readings stay still

  Scenario: Foam rides the crests of the nearer waves
    Given a 1.0 m sea with offshore wind
    When I draw the drifting layers
    Then the two nearer layers carry one foam sliver per wave on their crests
