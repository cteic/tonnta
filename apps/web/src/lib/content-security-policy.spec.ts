import { describe, expect, it } from 'vitest';

import { contentSecurityPolicy } from './content-security-policy.js';

const WORKER: string[] = ['https://worker.example'];

function directive(policy: string, name: string): string[] {
  const found = policy.split('; ').find((part) => part.startsWith(`${name} `));
  return found === undefined ? [] : found.split(' ').slice(1);
}

describe('contentSecurityPolicy', () => {
  it('lets the browser call the named worker and no other workers.dev host', () => {
    const policy = contentSecurityPolicy({ development: false, connectOrigins: WORKER });
    expect(directive(policy, 'connect-src')).toEqual([
      "'self'",
      'https://worker.example',
      'https://cloudflareinsights.com',
    ]);
    expect(policy).not.toContain('*.workers.dev');
  });

  it('allows neither eval nor localhost in a build', () => {
    const policy = contentSecurityPolicy({ development: false, connectOrigins: WORKER });
    expect(directive(policy, 'script-src')).not.toContain("'unsafe-eval'");
    expect(policy).not.toContain('localhost');
  });

  it('allows eval and localhost under next dev', () => {
    const policy = contentSecurityPolicy({ development: true, connectOrigins: WORKER });
    expect(directive(policy, 'script-src')).toContain("'unsafe-eval'");
    expect(directive(policy, 'connect-src')).toEqual(
      expect.arrayContaining(['http://localhost:*', 'ws://localhost:*'])
    );
  });

  it('keeps the page out of frames and forms on other sites', () => {
    const policy = contentSecurityPolicy({ development: false, connectOrigins: WORKER });
    expect(directive(policy, 'frame-ancestors')).toEqual(["'none'"]);
    expect(directive(policy, 'form-action')).toEqual(["'self'"]);
  });
});
