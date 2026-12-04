import { createElement } from 'react';

import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect } from 'vitest';

import { DEFAULT_THEME_ID, THEMES, ThemeProvider } from '@tonnta/web-shell';
import type { ThemeId } from '@tonnta/web-shell';

import { PRICE_ANNUAL_EUR, PRICE_FOUNDER_EUR, formatEuro } from '@/lib/pricing';

import TermsPage from './page';

const feature = await loadFeature('./terms.feature');

function renderTerms(themeId: ThemeId = DEFAULT_THEME_ID): string {
  return renderToStaticMarkup(
    createElement(ThemeProvider, { initialThemeId: themeId, children: createElement(TermsPage) })
  );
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
    Then('it shows the same annual and founder prices as the Pro page', () => {
      expect(html).toContain(formatEuro(PRICE_ANNUAL_EUR));
      expect(html).toContain(formatEuro(PRICE_FOUNDER_EUR));
    });
    And('it links to the privacy policy', () => {
      expect(html).toContain('href="/privacy"');
    });
  });

  Scenario('The terms are readable in every theme', ({ Given, Then }) => {
    let pages: { html: string; text: string; textMuted: string }[] = [];
    Given('the terms page in each theme', () => {
      pages = THEMES.map((theme) => ({
        html: renderTerms(theme.id),
        text: theme.tokens.text,
        textMuted: theme.tokens.textMuted,
      }));
    });
    Then("its headings and text use that theme's text colours", () => {
      for (const page of pages) {
        expect(page.html).toContain(`line-height:1.6;color:${page.text}"`);
        expect(page.html).toContain(`color:${page.text};font-size:36px`);
        expect(page.html).toContain(`color:${page.text};font-size:22px`);
        expect(page.html).toContain(`color:${page.textMuted}`);
      }
    });
  });
});
