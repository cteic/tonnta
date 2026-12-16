Feature: Irish surf map
  Scenario: Local forecasts and regional surf guides share one catalogue
    Then each Irish forecast appears once at its own coordinates
    And each guide has a unique link and an Irish coastal location
    And a neighbouring break cannot borrow a forecast
