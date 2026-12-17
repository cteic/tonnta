Feature: Alert subscription payloads

  Scenario: A valid browser subscription becomes a subscribe payload
    Given a push subscription with an endpoint and both keys
    When I build the subscribe payload for donabate
    Then the payload carries the endpoint, keys and default thresholds

  Scenario: A subscription missing keys is rejected
    Given a push subscription with an endpoint but no keys
    When I build the subscribe payload for donabate
    Then no payload is produced

  Scenario: A subscription with an empty endpoint is rejected
    Given a push subscription with an empty endpoint
    When I build the subscribe payload for donabate
    Then no payload is produced

  Scenario: Custom thresholds are carried through
    Given a push subscription with an endpoint and both keys
    When I build the subscribe payload with a 0.6m wave threshold
    Then the payload asks for waves of at least 0.6m

  Scenario: The VAPID key decodes to bytes
    Given a url-safe base64 VAPID public key
    When I decode it
    Then I get a byte array matching the key contents

  Scenario: iOS Safari in the browser is told to install first
    Given an iPhone browser without push APIs
    When I detect alert support
    Then support is ios-needs-install

  Scenario: A browser with push APIs is supported
    Given a browser with service worker and push APIs
    When I detect alert support
    Then support is supported

  Scenario: A device with no service worker reads no push endpoint instead of waiting
    Given a browser where no service worker is registered
    When I read the existing push endpoint
    Then there is none, and the read settles

  Scenario: The card states the alert rule as facts for the spot
    Given limits of 0.8 m waves and 20 km/h wind
    When I write the card copy for Rossnowlagh
    Then the off copy names Rossnowlagh, both limits, daylight and the next day
    And the on copy names Rossnowlagh and both limits
    And neither copy has a verdict, recommendation or board

  Scenario: Limits picked on this device are read back
    Given limits of 1.0 m waves and 30 km/h wind saved on this device
    When I read the stored limits
    Then I get 1.0 m waves and 30 km/h wind

  Scenario: Stored limits that the card does not offer are ignored
    When I read stored limits that are missing, not JSON, the wrong shape or not on offer
    Then no stored limits are returned

  Scenario: Every offered limit can be stored and read back
    Then each wave and wind option survives a save and a read
    And the default limits are among the options

  Scenario: Alerts stored for this beach show the stored limits
    Given the worker holds alerts for donabate at 0.4 m waves and 30 km/h wind
    When the card on the donabate page checks this browser's alerts
    Then the alerts read as on
    And the limits are the stored 0.4 m and 30 km/h
    And 0.4 m is offered alongside the usual wave limits

  Scenario: Alerts stored for another beach are named, not claimed for this one
    Given the worker holds alerts for rossnowlagh at 0.8 m waves and 20 km/h wind
    When the card on the donabate page checks this browser's alerts
    Then the alerts read as set for another beach
    And the copy names Rossnowlagh and offers to move them to Donabate

  Scenario: A browser subscription the worker does not hold reads as off
    Given the worker holds no alerts for this browser
    When the card on the donabate page checks this browser's alerts
    Then the alerts read as off

  Scenario: A failed check is neither on nor off
    Given the worker cannot be reached, answers 500, or answers a malformed body
    When the card on the donabate page checks this browser's alerts each time
    Then each check reads as not checked

  Scenario: Turning alerts off can be retried after a failed delete
    Given the worker rejects the first delete and accepts the retry
    When the first opt-out fails
    Then the browser keeps its subscription
    And retry deletes the same endpoint before browser cleanup

  Scenario: Browser cleanup failure does not undo a successful delete
    Given the worker has no remaining alert for the endpoint
    When I turn the alerts off
    Then browser cleanup was attempted without reporting alerts are still enabled
