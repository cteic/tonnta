import { createElement } from 'react';

import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect } from 'vitest';

import { PRICE_ANNUAL_EUR, PRICE_FOUNDER_EUR, formatEuro } from '@/lib/pricing';

import TermsPage from './page';

const feature = await loadFeature('./terms.feature');

function renderTerms(): string {
  return renderToStaticMarkup(createElement(TermsPage));
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('The terms say Tonnta is not a safety service', ({ Given, Then, And }) => {
    let html = '';
    Given('the terms page', () => {
      html = renderTerms();
    });
    Then('it says Tonnta is information, not advice', () => {
      expect(html).toContain('Tonnta is information, not advice.');
    });
    And('it says Tonnta is not a safety or rescue service', () => {
      expect(html).toContain('not a safety or rescue service');
    });
    And('it gives the emergency numbers', () => {
      expect(html).toContain('call 112 or 999');
    });
  });

  Scenario('The terms show the current Pro prices', ({ Given, Then, And }) => {
    let html = '';
    Given('the terms page', () => {
      html = renderTerms();
    });
    Then('it shows the annual and founder prices from the pricing module', () => {
      expect(html).toContain(formatEuro(PRICE_ANNUAL_EUR));
      expect(html).toContain(formatEuro(PRICE_FOUNDER_EUR));
    });
    And('it links to the privacy policy', () => {
      expect(html).toContain('href="/privacy"');
    });
  });
});
