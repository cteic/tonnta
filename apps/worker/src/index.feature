Feature: The worker entry point

  Scenario: An unknown path is not found
    When a browser asks for /nowhere
    Then the worker answers 404 with an error body

  Scenario: A known path with the wrong method is not found
    When a browser sends GET to /subscribe
    Then the worker answers 404 with an error body

  Scenario: A preflight from an allowed site names that site
    Given https://www.tonnta.surf is on the allow-list
    When https://www.tonnta.surf sends a preflight for /subscribe
    Then the worker answers 204
    And the response allows https://www.tonnta.surf to POST and DELETE
    And the response varies by origin

  Scenario: A preflight from any other site keeps the site origin
    Given https://www.tonnta.surf is on the allow-list
    When https://example.com sends a preflight for /subscribe
    Then the response allows only https://tonnta.surf

  Scenario: A browser subscribes and then unsubscribes
    Given no browser has subscribed to alerts
    When a browser subscribes with a push service endpoint and no preferences
    Then the subscribe is answered 200
    And the subscription is stored for Donabate with the default thresholds
    When the same browser unsubscribes
    Then the unsubscribe is answered 200
    And no subscription is stored

  Scenario: An invalid subscription is refused
    Given no browser has subscribed to alerts
    When a browser subscribes with a non push service endpoint, an unknown spot, a missing key and a body that is not JSON
    Then each request is answered 400
    And no subscription is stored
    And an unsubscribe without an endpoint is answered 400

  Scenario: A subscription with an oversized endpoint or key is refused
    Given no browser has subscribed to alerts
    When a browser subscribes with an oversized endpoint, an oversized p256dh, an oversized auth_key and an empty key
    Then each request is answered 400
    And no subscription is stored

  Scenario: Limits outside the allowed range are stored at the nearest allowed value
    Given no browser has subscribed to alerts
    When a browser subscribes asking for 9999m waves and wind of at most -5km/h
    Then the subscribe is answered 200
    And the subscription is stored with 5m waves and 5km/h wind
    When the same browser subscribes asking for -1m waves and a wind limit too large for a number
    Then the subscription is stored with 0.1m waves and 100km/h wind

  Scenario: One address that subscribes too often is refused
    Given no browser has subscribed to alerts
    When one address sends 21 subscribe requests inside an hour
    Then the first 20 are answered 200 and the last is answered 429
    And 20 subscriptions are stored
    And a subscribe from another address is still answered 200

  Scenario: The alert cron reads subscriptions a page at a time
    Given more Donabate subscribers than two pages hold
    And Donabate has 0.6m waves this afternoon
    When the alert cron runs at noon
    Then every subscriber is sent one alert
    And no query returned more than one page of subscriptions
    And the Donabate forecast was fetched once

  Scenario: One spot's failing forecast does not stop the alerts for another
    Given a Rossnowlagh subscriber stored before a Donabate subscriber
    And the Rossnowlagh forecast fails and Donabate has 0.6m waves this afternoon
    When the alert cron runs at noon
    Then only the Donabate subscriber is sent an alert
    And the Donabate subscriber is marked as alerted

  Scenario: A subscriber still cooling down is not alerted again
    Given a Donabate subscriber alerted 13 hours ago and one never alerted
    And Donabate has 0.6m waves this afternoon
    When the alert cron runs at noon
    Then only the subscriber never alerted is sent an alert

  Scenario: A subscription the push service has dropped is deleted
    Given two Donabate subscribers whose push service answers 410 for one and 500 for the other
    And Donabate has 0.6m waves this afternoon
    When the alert cron runs at noon
    Then the subscription answered 410 is deleted
    And the subscription answered 500 is kept
    And the 500 failure is logged with its status and spot but not the endpoint

  Scenario Outline: Paused alerts send nothing and keep every subscription
    Given a Donabate subscriber never alerted
    And Donabate has 0.6m waves this afternoon
    When the alert cron runs at noon with alerts set to <setting>
    Then no alert is sent
    And the subscription is kept and not marked as alerted

    Examples:
      | setting |
      | off     |
      | unset   |

  Scenario: The alert sent states the forecast hour and no verdict
    Given a Donabate subscriber never alerted
    And Donabate has 0.6m waves this afternoon
    When the alert cron runs at noon
    Then the alert names Donabate and the first afternoon hour in local time
    And the alert states the waves and wind and says it is not advice
    And the alert has no verdict, recommendation or board

  Scenario: Each subscriber's own limits decide the alert
    Given a Donabate subscriber asking for 0.5m waves and one asking for 0.8m waves
    And Donabate has 0.6m waves this afternoon
    When the alert cron runs at noon
    Then only the subscriber asking for 0.5m waves is sent an alert
    And the subscriber asking for 0.8m waves is not marked as alerted

  Scenario: A subscriber whose wind limit the forecast exceeds is not alerted
    Given a Donabate subscriber asking for wind of at most 10km/h
    And Donabate has 0.6m waves this afternoon
    When the alert cron runs at noon
    Then no alert is sent

  Scenario: A browser reads back what is stored for its endpoint
    Given a Rossnowlagh subscriber asking for 0.8m waves and 20km/h wind
    When https://www.tonnta.surf asks what is stored for that endpoint
    Then the worker answers 200 with Rossnowlagh and both limits
    And the response allows https://www.tonnta.surf

  Scenario: An endpoint that is not stored is not found
    Given no browser has subscribed to alerts
    When a browser asks what is stored for a push service endpoint
    Then the worker answers 404 with an error body

  Scenario: A lookup without a push service endpoint is refused
    When a browser asks what is stored for a non push service endpoint and for no endpoint
    Then each lookup is answered 400
