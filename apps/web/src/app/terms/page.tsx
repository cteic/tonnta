import type { Metadata } from 'next';
import Link from 'next/link';

import { LegalPage, LegalSection } from '@/components/legal-page';
import { indexingMetadata } from '@/lib/page-metadata';
import { formatEuro, PRICE_ANNUAL_EUR, PRICE_FOUNDER_EUR } from '@/lib/pricing';

const BASE_METADATA: Metadata = {
  title: 'Terms of service',
  description:
    'The terms for using the Tonnta website and app: what Tonnta is, what it is not, and how Pro works.',
  alternates: { canonical: '/terms' },
};

export async function generateMetadata(): Promise<Metadata> {
  return { ...BASE_METADATA, ...(await indexingMetadata()) };
}

const UPDATED = '4 December 2026';
const CONTACT = 'contact@cteic.ie';

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated={UPDATED}>
      <p>
        These terms cover the Tonnta website at tonnta.surf, the Tonnta app for iOS and Android, and
        its home-screen widgets. Tonnta is made by Comhairle Teicneolaíochta Teoranta (cteic), a
        company registered in Ireland. By using Tonnta, you agree to these terms.
      </p>

      <LegalSection title="What Tonnta is">
        <p>
          Tonnta shows surf conditions: wave height and period, wind, tides and buoy readings. The
          figures come from public sources, including Open-Meteo, the Marine Institute and Met
          Éireann. Forecasts are open-water estimates. Waves breaking at the beach are often
          smaller.
        </p>
      </LegalSection>

      <LegalSection title="What Tonnta is not">
        <p>
          Tonnta is information, not advice. It does not tell you whether the sea is safe, and it is
          not a safety or rescue service. The sea can be dangerous. Before you go in, check the
          conditions yourself, read lifeguard flags and local signs, and know your own limits.
        </p>
        <p>In an emergency, call 112 or 999 and ask for the Coast Guard.</p>
      </LegalSection>

      <LegalSection title="Accuracy">
        <p>
          We show the data as our sources give it. It can be late, wrong or missing, for example
          when a buoy goes offline. We do not promise that Tonnta is accurate, complete or always
          available.
        </p>
      </LegalSection>

      <LegalSection title="Tonnta Pro">
        <p>
          The daily conditions are free. Tonnta Pro adds surf alerts. It costs{' '}
          {formatEuro(PRICE_ANNUAL_EUR)} a year, or {formatEuro(PRICE_FOUNDER_EUR)} once for the
          founder deal. Prices include VAT.
        </p>
        <p>
          Our checkout provider sells Pro to you as merchant of record. Its terms cover payment,
          renewal and refunds, and you see them at checkout. The founder deal covers the Pro
          features that exist at launch. Major new features may be offered separately.
        </p>
      </LegalSection>

      <LegalSection title="Fair use">
        <p>
          Do not overload, scrape or resell the service, or try to get around its limits. Some of
          our data sources need credit when reused, such as Open-Meteo and the Marine Institute
          under CC BY 4.0. If you reuse their data, follow their licences.
        </p>
      </LegalSection>

      <LegalSection title="Liability">
        <p>
          You use Tonnta at your own risk. As far as Irish law allows, cteic is not liable for any
          loss or injury that comes from relying on Tonnta. Nothing in these terms limits liability
          that the law does not allow us to limit, or affects your rights as a consumer.
        </p>
      </LegalSection>

      <LegalSection title="Your data">
        <p>
          The <Link href="/privacy">privacy policy</Link> explains what we store and how to delete
          it.
        </p>
      </LegalSection>

      <LegalSection title="Changes and law">
        <p>
          If these terms change, we update this page and the date at the top. Irish law governs
          these terms. If you live in the EU, you also keep the protections of your own
          country&apos;s consumer law.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
