Feature: Terms of service

  The store listings link to these terms, so they must say plainly what
  Tonnta is not. Nothing is on sale, so they quote no prices.

  Scenario: The terms say Tonnta is not a safety service
    Given the terms page
    Then it says Tonnta is information, not advice
    And it says Tonnta is not a safety or rescue service
    And it gives the emergency numbers

  Scenario: The terms offer nothing for sale
    Given the terms page
    Then it mentions no Pro plan and no price
    And it links to the privacy policy

  Scenario: The terms are readable in every theme
    Given the terms page in each theme
    Then its headings and text use that theme's text colours
