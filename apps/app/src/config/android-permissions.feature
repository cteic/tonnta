Feature: Android permissions

  Libraries add Android permissions that Tonnta never uses. Play shows every
  permission on the listing, so the app config blocks the unused ones.

  Scenario: The app blocks permissions it never uses
    Given the app config
    Then it blocks drawing over other apps
    And it blocks reading and writing shared storage
