/**
 * The Content-Security-Policy header for every page. `next.config.js` loads
 * this before any TypeScript is compiled, so it stays plain JavaScript.
 *
 * `next dev` needs eval for fast refresh and talks to local servers. A build
 * never does, so neither is allowed outside development.
 *
 * @param {{ development: boolean, connectOrigins: readonly string[] }} options
 *   `connectOrigins` lists every other origin the browser may call.
 * @returns {string}
 */
export function contentSecurityPolicy({ development, connectOrigins }) {
  const scriptSources = [
    "'self'",
    "'unsafe-inline'",
    ...(development ? ["'unsafe-eval'"] : []),
    'https://static.cloudflareinsights.com',
  ];
  const connectSources = [
    "'self'",
    ...connectOrigins,
    'https://cloudflareinsights.com',
    ...(development ? ['http://localhost:*', 'ws://localhost:*'] : []),
  ];
  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connectSources.join(' ')}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "worker-src 'self'",
  ].join('; ');
}
