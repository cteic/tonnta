Feature: Reading Marine Institute ERDDAP responses

  Scenario: The latest buoy reading comes from a saved M2 response
    Given ERDDAP returns the saved IWBNetwork response for M2
    When the buoy observation is fetched for M2
    Then it asks IWBNetwork for station M2 over the last two days
    And it returns the 13:00 UTC reading from M2
    And the wind speed is converted from knots to km/h

  Scenario: Tide predictions come from a saved Skerries response
    Given ERDDAP returns the saved tide prediction response for Skerries
    When the tide events are fetched for Skerries over 3 days
    Then it asks IMI_TidePrediction_HighLow for station Skerries over the next 3 days
    And it returns two lows and two highs in time order with heights in metres

  Scenario: Tide predictions can reach back for turns that have passed
    Given ERDDAP returns the saved tide prediction response for Skerries
    When the tide events are fetched for Skerries over 2 days and the last 24 hours
    Then it asks IMI_TidePrediction_HighLow for station Skerries from 24 hours ago

  Scenario: Tide gauge readings come from a saved Skerries Harbour response
    Given ERDDAP returns the saved tide gauge response for Skerries Harbour
    When the tide gauge readings are fetched for Skerries Harbour over 60 minutes
    Then it asks IrishNationalTideGaugeNetwork for Skerries Harbour over the last 60 minutes
    And it returns four readings five minutes apart, oldest first

  Scenario: An empty rows array yields no data
    Given ERDDAP returns a table with no rows
    Then the buoy observation is undefined
    And the tide events are an empty list
    And the tide gauge readings are an empty list

  Scenario: An empty window answered with 404 is no data, not an error
    Given ERDDAP answers with its saved "no matching results" 404
    Then the buoy observation is undefined
    And the tide events are an empty list
    And the tide gauge readings are an empty list

  Scenario: Any other 404 still throws
    Given ERDDAP answers 404 because the dataset is not found
    Then fetching the buoy observation throws "ERDDAP IWBNetwork: HTTP 404"
    And fetching the tide events throws "ERDDAP tides: HTTP 404"
    And fetching the tide gauge readings throws "ERDDAP tide gauge: HTTP 404"

  Scenario: A missing buoy measurement column drops only that field
    Given ERDDAP returns the saved M2 response without the WaveHeight column
    Then the buoy observation has no wave height
    And it keeps the 13:00 UTC time, the wave period, the wind and the sea temperature

  Scenario: A missing required column throws
    Given ERDDAP returns the saved responses with a required column removed
    Then fetching the buoy observation throws "ERDDAP: missing column time"
    And fetching the tide events throws "ERDDAP: missing column tide_time_category"
    And fetching the tide gauge readings throws "ERDDAP: missing column Water_Level_OD_Malin"

  Scenario: A server error throws
    Given ERDDAP answers with HTTP 500
    Then fetching the buoy observation throws "ERDDAP IWBNetwork: HTTP 500"
    And fetching the tide events throws "ERDDAP tides: HTTP 500"
    And fetching the tide gauge readings throws "ERDDAP tide gauge: HTTP 500"

  Scenario: Malformed JSON throws
    Given ERDDAP answers 200 with a truncated JSON body
    Then every ERDDAP fetch throws a JSON syntax error

  Scenario: Null and NaN cells drop only what they affect
    Given the saved responses with null and NaN cells in the newest rows
    Then the buoy observation keeps its time and drops the missing wave height and sea temperature
    And the tide event with no height is skipped
    And the tide gauge reading with no level is skipped
