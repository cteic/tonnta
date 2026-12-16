Feature: Local scenery in the forecast

  Scenario: Switching Irish surf spots
    Then each Irish beach has its own coastal silhouette

  Scenario: No artwork for this location
    Then a foreign or unknown beach has no Irish scenery
