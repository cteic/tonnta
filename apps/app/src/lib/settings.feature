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

  Scenario: The version line names the code that is running
    Given app version 1.0.0, build 4
    Then the store build reads "1.0.0 (4) · built in"
    And an over-the-air update reads "1.0.0 (4) · update 3f2a9c01"

  Scenario: Every data source is credited with its licence
    Then Open-Meteo and the Marine Institute are listed under CC BY 4.0
