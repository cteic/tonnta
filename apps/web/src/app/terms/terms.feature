Feature: Terms of service

  The store listings link to these terms, so they must say plainly what
  Tonnta is not, and show the Pro prices the Pro page charges.

  Scenario: The terms say Tonnta is not a safety service
    Given the terms page
    Then it says Tonnta is information, not advice
    And it says Tonnta is not a safety or rescue service
    And it gives the emergency numbers

  Scenario: The terms show the current Pro prices
    Given the terms page
    Then it shows the annual and founder prices from the pricing module
    And it links to the privacy policy
