import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { renderReport } from './report.ts';

/** Reads every snapshot under a directory and writes the accuracy report as Markdown. */

function snapshotFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter((name) => /snapshot-[^/]*\.json$/.test(name))
    .map((name) => join(directory, name))
    .sort();
}

const { values } = parseArgs({
  options: {
    in: { type: 'string', default: 'out' },
    out: { type: 'string', default: 'report.md' },
  },
});

const snapshots: unknown[] = [];
for (const file of snapshotFiles(values.in)) {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    snapshots.push(parsed);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    process.stdout.write(`::warning::Skipped ${file}: ${reason}\n`);
  }
}

const report = renderReport(snapshots);
writeFileSync(values.out, report);
process.stdout.write(`Wrote ${values.out} from ${snapshots.length} snapshots\n`);
