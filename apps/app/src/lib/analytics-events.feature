Feature: What the app tells analytics

  Scenario: Opening the outlook records the spot and no rating
    Given an outlook at Donabate
    Then the outlook_viewed event carries only spot "donabate"
