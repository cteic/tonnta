import type { Metadata, MetadataRoute } from 'next';

import { readFileSync } from 'node:fs';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { DEFAULT_SPOT_ID, SPOTS } from '@tonnta/data';

import {
  buildPageMetadata,
  buildRobotsMetadata,
  buildRobotsTxt,
  buildSitemapEntries,
} from './discoverability';
import { isProductionHost, PRODUCTION_ORIGIN, SITE_DESCRIPTION, SITE_TAGLINE } from './site';
import { SURF_SPOTS } from './spot-links';

const feature = await loadFeature('./discoverability.feature');

function readSiteGuide(): string {
  return readFileSync(new URL('../../public/llms.txt', import.meta.url), 'utf8');
}

const TRAINING_ONLY = [
  'CCBot',
  'Bytespider',
  'Amazonbot',
  'meta-externalagent',
  'Applebot-Extended',
];

const CITATION_CRAWLERS = [
  'ClaudeBot',
  'Google-Extended',
  'GPTBot',
  'OAI-SearchBot',
  'PerplexityBot',
];

/** Every user-agent whose group carries a blanket `Disallow: /`. */
function blockedAgents(body: string): string[] {
  const blocked: string[] = [];
  let current: string | undefined;
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('User-agent:')) {
      current = line.slice('User-agent:'.length).trim();
      continue;
    }
    if (line === 'Disallow: /' && current !== undefined) {
      blocked.push(current);
    }
  }
  return blocked;
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'The live site publishes content signals and a sitemap',
    ({ Given, When, Then, And }) => {
      let indexable = false;
      let body = '';

      Given('the production host tonnta.surf', () => {
        indexable = isProductionHost('tonnta.surf');
        expect(indexable).toBe(true);
      });
      When('I build the robots.txt body', () => {
        body = buildRobotsTxt({ siteUrl: PRODUCTION_ORIGIN, indexable });
      });
      Then(
        'it carries the Content-Signal line allowing search and AI input but not training',
        () => {
          const signal = body
            .split('\n')
            .find((line) => line.startsWith('Content-Signal:'))
            ?.slice('Content-Signal:'.length)
            .split(',')
            .map((part) => part.trim());
          expect(signal).toEqual(['search=yes', 'ai-input=yes', 'ai-train=no']);
        }
      );
      And('it reserves rights under Article 4 of the EU copyright directive', () => {
        expect(body).toContain(
          '# ANY RESTRICTIONS EXPRESSED VIA CONTENT SIGNALS ARE EXPRESS RESERVATIONS OF\n' +
            '# RIGHTS UNDER ARTICLE 4 OF THE EUROPEAN UNION DIRECTIVE 2019/790 ON COPYRIGHT\n' +
            '# AND RELATED RIGHTS IN THE DIGITAL SINGLE MARKET.'
        );
      });
      And('it allows crawling and points at the sitemap', () => {
        expect(body).toContain('User-agent: *');
        expect(body).toContain('Allow: /');
        expect(body.trimEnd().endsWith(`Sitemap: ${PRODUCTION_ORIGIN}/sitemap.xml`)).toBe(true);
      });
      And('it keeps crawlers out of the API path but leaves the MCP endpoint open', () => {
        expect(body).toContain('Disallow: /api/');
        expect(body).not.toContain('Disallow: /mcp');
      });
    }
  );

  Scenario(
    'Training-only crawlers are blocked, citation crawlers are not',
    ({ Given, When, Then, And }) => {
      let body = '';
      let blocked: string[] = [];

      Given('the production robots.txt body', () => {
        body = buildRobotsTxt({ siteUrl: PRODUCTION_ORIGIN, indexable: true });
      });
      When('I read the per-crawler groups', () => {
        blocked = blockedAgents(body);
      });
      Then('every training-only crawler has its own Disallow group', () => {
        expect(blocked).toEqual(TRAINING_ONLY);
        for (const crawler of TRAINING_ONLY) {
          expect(body).toContain(`User-agent: ${crawler}`);
        }
      });
      And('no citation or grounding crawler is blocked', () => {
        for (const crawler of CITATION_CRAWLERS) {
          expect(blocked).not.toContain(crawler);
          expect(body).not.toContain(`User-agent: ${crawler}`);
        }
        expect(body).toContain('allowed ON PURPOSE');
      });
      And('the wildcard group still allows the site', () => {
        expect(blocked).not.toContain('*');
      });
    }
  );

  Scenario('A preview deployment is closed to crawlers', ({ Given, When, Then, And }) => {
    let indexable = true;
    let body = '';

    Given('a Workers versioned preview host', () => {
      indexable = isProductionHost('428de8dc-tonnta-web.pete-9c4.workers.dev');
      expect(indexable).toBe(false);
    });
    When('I build the robots.txt body', () => {
      body = buildRobotsTxt({ siteUrl: PRODUCTION_ORIGIN, indexable });
    });
    Then('it disallows everything', () => {
      expect(body).toContain('User-agent: *');
      expect(body).toContain('Disallow: /');
      expect(body).not.toContain('Allow: /');
    });
    And('it carries no Content-Signal line and no sitemap', () => {
      expect(body).not.toContain('Content-Signal');
      expect(body).not.toContain('Sitemap:');
    });
  });

  Scenario('Only the live domain counts as production', ({ Given, When, Then }) => {
    let hosts: string[] = [];
    let results: boolean[] = [];

    Given('the live domain, the workers.dev alias, a preview host and localhost', () => {
      hosts = [
        'tonnta.surf',
        'WWW.Tonnta.Surf',
        'tonnta-web.pete-9c4.workers.dev',
        '428de8dc-tonnta-web.pete-9c4.workers.dev',
        'tonnta.pages.dev',
        'localhost:3000',
      ];
    });
    When('I check each for production', () => {
      results = hosts.map((host) => isProductionHost(host));
    });
    Then('only the two tonnta.surf hosts are production', () => {
      expect(results).toEqual([true, true, false, false, false, false]);
      expect(isProductionHost(null)).toBe(false);
      expect(isProductionHost(undefined)).toBe(false);
      expect(isProductionHost('')).toBe(false);
      expect(isProductionHost('evil-tonnta.surf')).toBe(false);
    });
  });

  Scenario('The sitemap lists every public route', ({ Given, When, Then, And }) => {
    let origin = '';
    let entries: MetadataRoute.Sitemap = [];
    const lastModified = new Date('2026-08-18T09:00:00.000Z');

    Given('the production origin', () => {
      origin = PRODUCTION_ORIGIN;
    });
    When('I build the sitemap entries', () => {
      entries = buildSitemapEntries(origin, lastModified);
    });
    Then(
      'it lists the home page, the map, the swell map, the session log, the about page, the privacy policy and the terms as absolute URLs',
      () => {
        expect(entries.slice(0, 7).map((entry) => entry.url)).toEqual([
          `${origin}/`,
          `${origin}/map`,
          `${origin}/swell`,
          `${origin}/log`,
          `${origin}/about`,
          `${origin}/privacy`,
          `${origin}/terms`,
        ]);
        expect(entries.every((entry) => entry.lastModified === lastModified)).toBe(true);
        expect(entries.every((entry) => entry.url.startsWith(`${origin}/`))).toBe(true);
      }
    );
    And('it lists a spot route for every Irish spot except the default one', () => {
      const expected = SPOTS.filter(
        (spot) => spot.country === 'IE' && spot.id !== DEFAULT_SPOT_ID
      ).map((spot) => `${origin}/s/${spot.id}`);
      expect(expected.length).toBeGreaterThan(0);
      expect(
        entries
          .filter((entry) => entry.url.includes('/s/') && !entry.url.includes('/swim/'))
          .map((entry) => entry.url)
      ).toEqual(expected);
      expect(entries.map((entry) => entry.url)).not.toContain(`${origin}/s/${DEFAULT_SPOT_ID}`);
    });
    And('the home page is the highest priority entry', () => {
      expect(entries[0]?.priority).toBe(1);
      expect(entries[0]?.changeFrequency).toBe('hourly');
    });
  });

  Scenario('Nothing points crawlers at the retired Pro page', ({ Given, Then }) => {
    let urls: string[] = [];
    let siteGuide = '';

    Given('the sitemap entries and the site guide for LLMs', () => {
      urls = buildSitemapEntries(PRODUCTION_ORIGIN, new Date()).map((entry) => entry.url);
      siteGuide = readFileSync(new URL('../../public/llms.txt', import.meta.url), 'utf8');
    });
    Then('neither mentions the Pro page', () => {
      expect(urls).not.toContain(`${PRODUCTION_ORIGIN}/pro`);
      expect(siteGuide).not.toContain('/pro');
    });
  });

  Scenario('Robots meta directives follow the host', ({ Given, When, Then, And }) => {
    let hosts: string[] = [];
    let directives: Metadata['robots'][] = [];

    Given('the production host and a preview host', () => {
      hosts = ['tonnta.surf', '428de8dc-tonnta-web.pete-9c4.workers.dev'];
    });
    When('I build the robots meta for each', () => {
      directives = hosts.map((host) => buildRobotsMetadata(isProductionHost(host)));
    });
    Then('the production host is indexed and followed', () => {
      expect(directives[0]).toMatchObject({ index: true, follow: true });
    });
    And('the preview host is neither indexed nor followed', () => {
      expect(directives[1]).toEqual({ index: false, follow: false });
    });
  });
  Scenario(
    'Each page shares under its own title, description and address',
    ({ Given, When, Then, And }) => {
      const page = {
        title: 'About this information',
        description: 'Where Tonnta gets its surf data.',
        path: '/about',
      };
      let metadata: Metadata = {};

      Given('the about page title, description and path', () => {
        expect(page.path).toBe('/about');
      });
      When('I build the page metadata', () => {
        metadata = buildPageMetadata(page);
      });
      Then('the canonical address and the share address are both the about path', () => {
        expect(metadata.alternates?.canonical).toBe('/about');
        expect(metadata.openGraph?.url).toBe('/about');
      });
      And('the share card carries the about title and description, not the home page ones', () => {
        expect(metadata.title).toBe('About this information');
        expect(metadata.openGraph?.title).toBe('About this information · Tonnta');
        expect(metadata.openGraph?.description).toBe(page.description);
        expect(metadata.twitter?.title).toBe('About this information · Tonnta');
        expect(metadata.twitter?.description).toBe(page.description);
        expect(JSON.stringify(metadata.openGraph?.images)).toContain('/opengraph-image');
        expect(JSON.stringify(metadata.twitter?.images)).toContain('/opengraph-image');
      });
    }
  );

  Scenario('The site guide for LLMs names every public page', ({ Given, Then }) => {
    let urls: string[] = [];
    let siteGuide = '';

    Given('the sitemap entries and the site guide for LLMs', () => {
      urls = buildSitemapEntries(PRODUCTION_ORIGIN, new Date()).map((entry) => entry.url);
      siteGuide = readSiteGuide();
    });
    Then('the site guide links every sitemap address', () => {
      const missing = urls.filter((url) => !siteGuide.includes(`(${url})`));
      expect(missing).toEqual([]);
    });
  });

  Scenario('Crawler-facing text carries no em dash', ({ Given, Then }) => {
    let robots = '';
    let siteGuide = '';

    Given('the production robots.txt body and the site guide for LLMs', () => {
      robots = buildRobotsTxt({ siteUrl: PRODUCTION_ORIGIN, indexable: true });
      siteGuide = readSiteGuide();
    });
    Then('neither contains an em dash', () => {
      expect(robots).not.toContain('\u2014');
      expect(siteGuide).not.toContain('\u2014');
    });
  });

  Scenario('The site description counts the spots the registry holds', ({ Given, Then, And }) => {
    let others = 0;

    Given('the Irish spots in the registry', () => {
      others = SURF_SPOTS.length - 1;
      expect(others).toBeGreaterThan(0);
    });
    Then('the site description and the site guide name Donabate and that many other spots', () => {
      const phrase = `Donabate and ${others} other Irish surf spots`;
      expect(SITE_DESCRIPTION).toContain(phrase);
      expect(readSiteGuide()).toContain(`and ${others} other Irish surf spots`);
    });
    And('the tagline does not name one beach', () => {
      expect(SITE_TAGLINE).toBe('Irish surf conditions, at a glance.');
    });
  });
});
