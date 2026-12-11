Feature: Moon phase for the night sky

  Scenario: The new moon of 11 January 2024 is dark
    Given the clock reads 2024-01-11T11:57:00Z at Donabate
    When I compute the moon phase
    Then the moon is new
    And almost none of its face is lit

  Scenario: The full moon of 25 January 2024 is fully lit
    Given the clock reads 2024-01-25T17:54:00Z at Donabate
    When I compute the moon phase
    Then the moon is full
    And almost all of its face is lit

  Scenario: A waxing moon in Ireland is lit on the right
    Given the clock reads 2024-01-18T03:52:00Z at Donabate
    When I compute the moon phase
    Then the moon is at first quarter
    And the lit side is the right

  Scenario: A waning moon in Ireland is lit on the left
    Given the clock reads 2024-02-02T23:18:00Z at Donabate
    When I compute the moon phase
    Then the moon is at last quarter
    And the lit side is the left

  Scenario: South of the equator the same moon is lit on the other side
    Given the clock reads 2024-01-18T03:52:00Z at Sydney
    When I compute the moon phase
    Then the moon is at first quarter
    And the lit side is the left

  Scenario: A new moon draws no lit shape
    Given the clock reads 2024-01-11T11:57:00Z at Donabate
    When I draw the lit part of the moon
    Then the shape is empty

  Scenario: The sky names a quarter moon as tonight's phase
    Given the clock reads 2024-01-18T03:52:00Z at Donabate
    When I name tonight's moon
    Then the words read "Tonight's moon is at first quarter."

  Scenario: The sky names a new moon as tonight's phase
    Given the clock reads 2024-01-11T11:57:00Z at Donabate
    When I name tonight's moon
    Then the words read "Tonight's moon is new."
