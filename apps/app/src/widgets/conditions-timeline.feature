Feature: What the home-screen widget shows for each hour

  Scenario: A daylight hour shows waves and wind with no verdict
    Given a timeline whose first hour has 0.7m waves at 4s and a 23km/h wind
    When I turn it into widget entries
    Then the first entry reads "0.7m @ 4s" under "Domhnach Bat"
    And the wind line reads "23km/h WSW cross-off · gusts 30km/h"
    And no field carries a verdict, a reason or a board

  Scenario: A large or small sea reads the same way
    Given a timeline whose first hour has 0.1m waves
    When I turn it into widget entries
    Then the first entry reads "0.1m @ 4s"
    And no field carries a verdict, a reason or a board

  Scenario: Entries are dated at the start of each hour and labelled in local time
    Given a timeline whose first hour has 0.7m waves at 4s and a 23km/h wind
    When I turn it into widget entries
    Then the timeline ends with an update-needed entry
    And the first entry is dated 15:00 UTC
    And its footer reads "Donabate · Tue 16:00–17:00"

  Scenario: The current entry is the hour that contains now
    Given a timeline whose first hour has 0.7m waves at 4s and a 23km/h wind
    When I pick the entry for 16:40 UTC
    Then the picked entry is dated 16:00 UTC

  Scenario: A schema version 2 verdict response is rejected
    Given an endpoint that returns a version 2 timeline with a GO verdict
    When the widget fetches the timeline
    Then the fetch fails with "unexpected response shape"

  Scenario: A malformed response is rejected
    Given an endpoint that returns hours without wave or wind numbers
    When the widget fetches the timeline
    Then the fetch fails with "unexpected response shape"

  Scenario: A stalled endpoint times out
    Given an endpoint that never responds
    When the widget fetches the timeline with a 20ms timeout
    Then the fetch fails with "no response within 20ms"

  Scenario: An endpoint that stalls after its headers times out
    Given an endpoint that sends headers and then never finishes the body
    When the widget fetches the timeline with a 20ms timeout
    Then the fetch fails with "no response within 20ms"
