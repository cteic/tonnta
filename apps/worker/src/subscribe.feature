Feature: Subscribing a device to alerts

  Scenario: A browser subscription is stored
    When a browser posts a valid subscription
    Then the reply is 200
    And the subscription is stored with its thresholds

  Scenario: A threshold outside the sane range is refused
    When a subscription arrives with a negative wave threshold
    Then the reply is 422 and names the field
    And nothing is stored

  Scenario: A spot of the wrong type is refused, not replaced by the default
    When a subscription arrives with a number for the spot
    Then the reply is 422 and names the field
    And nothing is stored

  Scenario: Keys that are not push keys are refused
    When a subscription arrives with a megabyte-long key
    Then the reply is 413
    And nothing is stored

  Scenario: A field the worker does not know is refused
    When a subscription arrives with an entitlement email field
    Then the reply is 422 and names the field
    And nothing is stored

  Scenario: A form post is refused
    When a subscription arrives as a form post
    Then the reply is 415
    And nothing is stored

  Scenario: An error reply never repeats the rejected value
    When a subscription arrives with a secret where the key belongs
    Then the reply does not contain the secret
