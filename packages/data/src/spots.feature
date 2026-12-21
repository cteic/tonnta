Feature: Spot registry and per-spot thresholds

  Scenario: Fuerteventura spots resolve from the registry
    Given the spot id el-cotillo
    When I look it up in the registry
    Then I get El Cotillo in the Atlantic/Canary timezone

  Scenario: An unknown spot id resolves to nothing
    Given the spot id atlantis
    When I look it up in the registry
    Then no spot is found

  Scenario: Half a metre is a go at Donabate
    Given 0.5m waves at 6s with 12km/h offshore wind
    When I assess the hour at Donabate
    Then the verdict should be go

  Scenario: Half a metre is flat at El Cotillo
    Given 0.5m waves at 6s with 12km/h offshore wind
    When I assess the hour at El Cotillo
    Then the verdict should be flat

  Scenario: Donabate keeps its small-wave threshold with a period guard
    Given the spot id donabate
    When I resolve its thresholds
    Then the go-from threshold is 0.4m
    And the minimum GO period is 4 seconds

  Scenario: A Fuerteventura spot carries its own thresholds
    Given the spot id el-cotillo
    When I resolve its thresholds
    Then the go-from threshold is 0.8m

  Scenario: Every Irish spot names a real Marine Institute tide station
    Given the tide prediction stations and tide gauges the Marine Institute published on 9 December 2026
    Then every spot's tide prediction station is one of them
    And every spot's tide gauge is one of them

  Scenario: No spot name uses an em dash
    Given every spot in the registry
    Then no spot name or Irish name contains an em dash

  Scenario: Strandhill and Mullaghmore Head carry Irish names
    Given the spot registry
    Then Strandhill is "An Leathros" in Irish
    And Mullaghmore Head is "Ceann an Mhullaigh Mhóir" in Irish
    And Streedagh has no Irish name
