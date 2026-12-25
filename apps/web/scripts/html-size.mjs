// Measures the server-rendered home page HTML of the production build and
// fails when it is over budget or has lost the content a crawler reads.
//
//   pnpm build:packages && pnpm build:web
//   pnpm --filter @tonnta/web html-size
//
// Starts `next start` on a spare port with html-size-stub.mjs preloaded, so
// the page renders from fixed sample data at a fixed time: the size is the
// same on every run, and no request leaves the machine.
//
//   --out <file>   also write the HTML to a file
//   --serve        keep the server running (for screenshots) until interrupted

import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

/** Budgets for `/`, in bytes. Raise one only with a reason in the pull request. */
const RAW_BUDGET = 330_000;
const GZIP_BUDGET = 36_000;

/**
 * What a reader of the server-rendered HTML must still find, with no script
 * run: the main heading and the spot's conditions from the sample data.
 */
const REQUIRED_TEXT = [
  ['the hero reading', 'period 9s · gusts 31km/h · sea 14.7°C'],
  ['the hour by hour reading', 'Sat 13:00 · 1.4 m · 9 s · from ENE · gusts 31 km/h'],
  [
    'the sea parts of the hour',
    'Combined sea 1.4 m · 9 s · from ENE Primary 0.9 m · 11 s · from E Secondary 0.4 m · 6 s · from SE Wind waves 0.3 m · 4 s · from SSW',
  ],
  ['the time the forecast was read', 'Model estimates read 13:25'],
  ['the last forecast hour', 'Fri 10 0:00'],
  ['the week ahead', 'Fri 10 Jul 0.8 m'],
  ['the buoy reading', '0.90m waves 4.5s period'],
  ['the next tide', 'high Sat 14:12 1.7m OD Malin'],
  ['the sun times', '5:02 sunrise 21:55 sunset'],
];

/** What a reader sees: no tags, scripts or comments, and single spaces. */
function visibleText(html) {
  return html
    .replace(/<(script|style)[^>]*>[^]*?<\/\1>/g, ' ')
    .replace(/<!--[^]*?-->/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');
}

function missingContent(html) {
  const missing = [];
  const headings = html.match(/<h1[\s>][^]*?<\/h1>/g) ?? [];
  const heading = headings.length === 1 ? visibleText(headings[0]).trim() : '';
  if (heading !== 'Donabate surf conditions: waves 1.4m') {
    missing.push(`the main heading (found ${headings.length}: "${heading}")`);
  }
  const text = visibleText(html);
  for (const [name, words] of REQUIRED_TEXT) {
    if (!text.includes(words)) missing.push(`${name} ("${words}")`);
  }
  return missing;
}

const here = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(here, '..');
const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const outFile = outIndex === -1 ? undefined : args[outIndex + 1];
const serve = args.includes('--serve');

function freePort() {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once('error', fail);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() => {
        if (address === null || typeof address === 'string') fail(new Error('No free port'));
        else done(address.port);
      });
    });
  });
}

/** Fails when another process, such as an earlier `--serve` run, already holds the port. */
function assertPortFree(port) {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once('error', () => {
      fail(new Error(`Port ${port} is in use. Stop the process that holds it, or pick another.`));
    });
    probe.listen(port, '127.0.0.1', () => {
      probe.close(() => {
        done();
      });
    });
  });
}

async function fetchWhenReady(url, server) {
  const deadline = Date.now() + 60_000;
  const late = new Error(`${url} did not answer within 60 seconds`);
  for (;;) {
    if (server.exitCode !== null) throw new Error('next start exited. Build the app first.');
    const left = deadline - Date.now();
    if (left <= 0) throw late;
    // One deadline covers the request and the body, so a stalled server cannot hold the check open.
    const signal = AbortSignal.timeout(left);
    const response = await fetch(url, { signal }).catch(() => undefined);
    if (response?.ok === true) {
      return response.text().catch(() => {
        throw late;
      });
    }
    if (response !== undefined) throw new Error(`${url} answered HTTP ${response.status}`);
    if (Date.now() > deadline) throw late;
    await new Promise((wake) => setTimeout(wake, 500));
  }
}

const port = Number(process.env.HTML_SIZE_PORT ?? (await freePort()));
await assertPortFree(port);
const nextBin = createRequire(resolve(appDir, 'package.json')).resolve('next/dist/bin/next');
const stub = pathToFileURL(resolve(here, 'html-size-stub.mjs')).href;
const server = spawn(
  process.execPath,
  ['--import', stub, nextBin, 'start', '--port', String(port), '--hostname', '127.0.0.1'],
  {
    cwd: appDir,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, NODE_ENV: 'production' },
  }
);

let failed = false;
try {
  const url = `http://127.0.0.1:${port}/`;
  const html = await fetchWhenReady(url, server);
  const raw = Buffer.byteLength(html);
  const gzip = gzipSync(html, { level: 9 }).length;
  if (outFile !== undefined) writeFileSync(outFile, html);

  console.log(
    `home page HTML: ${raw} bytes raw (budget ${RAW_BUDGET}), ${gzip} bytes gzip (budget ${GZIP_BUDGET})`
  );
  if (raw > RAW_BUDGET) {
    failed = true;
    console.error(`FAIL raw size is ${raw - RAW_BUDGET} bytes over budget`);
  }
  if (gzip > GZIP_BUDGET) {
    failed = true;
    console.error(`FAIL gzip size is ${gzip - GZIP_BUDGET} bytes over budget`);
  }
  const missing = missingContent(html);
  for (const part of missing) {
    failed = true;
    console.error(`FAIL server-rendered HTML is missing ${part}`);
  }
  if (missing.length === 0) {
    console.log(
      `ok   main heading and ${REQUIRED_TEXT.length} spot readings are in the server-rendered HTML`
    );
  }

  if (serve) {
    console.log(`serving ${url} until interrupted`);
    await new Promise((stop) => {
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
    });
  }
} finally {
  server.kill();
}
process.exit(failed ? 1 : 0);
