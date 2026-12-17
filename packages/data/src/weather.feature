Feature: Reading the weather for the water

  Scenario: Thunderstorm codes are recognised
    Then weather codes 95, 96 and 99 are thunderstorms and 3 and 61 are not

  Scenario: Sea temperature bands give advice for an Irish beach
    Then 8°C is baltic, 11°C is bracing, 14°C is fresh, 17°C is mild and 20°C is warm

  Scenario: Sky follows the available forecast
    Then cloud, fog, precipitation and thunderstorms have distinct skies and unknown codes have no label

  Scenario: Grey seal
    Then the seal has a grey coat and a white glint in its eye by day and night

  Scenario: The weather veil is shared by web and native
    Then clear and partly cloudy skies have no veil, rain shares the overcast veil and night keeps its shape in a darker colour

  Scenario: The buoy marks the water
    Then the buoy leaves a shadow, a ripple and a reflection, each partly see-through
