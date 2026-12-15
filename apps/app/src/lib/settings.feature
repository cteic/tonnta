Feature: App settings

  Scenario: A new install keeps the Dawn theme
    Given no settings have been saved
    When the settings are read
    Then the theme preference is Dawn

  Scenario: A damaged settings file falls back to the default
    Given the saved settings name a theme the app does not know
    When the settings are read
    Then the theme preference is Dawn

  Scenario: Match my phone follows the phone's colour scheme
    Given the theme preference is Match my phone
    Then a phone in light mode draws the Day theme
    And a phone in dark mode draws the Dawn theme
    And a phone with no preference draws the Dawn theme

  Scenario: A chosen theme ignores the phone's colour scheme
    Given the theme preference is Day
    Then a phone in dark mode draws the Day theme

  Scenario: The Dawn theme keeps the status bar readable on a phone in light mode
    Given the theme preference is Dawn
    Then a phone in light mode draws light status bar icons
    And the navigation stack is given the same status bar style

  Scenario: The version line names the code that is running
    Given app version 1.0.0, build 4
    Then the store build reads "1.0.0 (4) · built in"
    And an over-the-air update reads "1.0.0 (4) · update 3f2a9c01"

  Scenario: Every data source is credited with its licence
    Then Open-Meteo and the Marine Institute are listed under CC BY 4.0

  Scenario: A new install shows Donabate
    Given no settings have been saved
    When the settings are read
    Then the spot is Donabate

  Scenario: A saved spot the app no longer offers falls back to Donabate
    Given the saved settings name the spot "corralejo"
    When the settings are read
    Then the spot is Donabate

  Scenario: A saved Irish spot is kept
    Given the saved settings name the spot "lahinch"
    When the settings are read
    Then the spot is Lahinch

  Scenario: The app offers the Irish spots only
    Then every offered spot is in Ireland
    And Donabate is offered

  Scenario: The home header puts the Irish name first
    Then Donabate reads "Domhnach Bat · Donabate"
    And a spot with no Irish name reads as its English name

  Scenario: The spot list says where each spot is
    Then Donabate's place puts its Irish name before its region
    And a spot with no Irish name shows its region alone
