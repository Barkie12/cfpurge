#!/usr/bin/env node

import { config } from 'dotenv';
import { resolve } from 'path';
import { Command } from 'commander';
import pc from 'picocolors';
import { findZoneByDomain, listZones, purgeEverything, purgeFiles } from './cloudflare.js';
import * as readline from 'readline';

config({ path: resolve(process.cwd(), '.env') });

const program = new Command();

function getToken(): string {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) {
    console.error(pc.red('Error:') + ' CLOUDFLARE_API_TOKEN is not set.');
    console.error('  Set it in your environment or a .env file in the current directory.');
    console.error('  Get your token at: https://dash.cloudflare.com/profile/api-tokens');
    process.exit(1);
  }
  return token;
}

async function resolveZoneId(token: string, zoneOption: string | undefined, urls: string[]): Promise<string> {
  if (zoneOption) return zoneOption;

  const envZone = process.env.CLOUDFLARE_ZONE_ID;
  if (envZone) return envZone;

  // Auto-detect zone from the first URL
  if (urls.length > 0) {
    const domain = urls[0];
    const zone = await findZoneByDomain(token, domain);
    if (zone) {
      console.log(pc.dim(`  Auto-detected zone: ${zone.name} (${zone.id})`));
      return zone.id;
    }
  }

  console.error(pc.red('Error:') + ' Could not determine Cloudflare Zone ID.');
  console.error('  Options:');
  console.error('    1. Set CLOUDFLARE_ZONE_ID in your .env file');
  console.error('    2. Pass --zone <zone-id> flag');
  console.error('    3. Run ' + pc.cyan('cfpurge zones') + ' to list your zone IDs');
  process.exit(1);
}

function prompt(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(question, ans => { rl.close(); resolve(ans); }));
}

program
  .name('cfpurge')
  .description('Purge URLs or entire zones from Cloudflare cache')
  .version('1.0.0');

// cfpurge <url> [urls...]
program
  .command('purge [urls...]', { isDefault: true })
  .description('Purge specific URLs from cache')
  .option('-z, --zone <zone-id>', 'Cloudflare Zone ID (overrides env)')
  .option('--all', 'Purge the entire zone cache instead of specific URLs')
  .action(async (urls: string[], opts: { zone?: string; all?: boolean }) => {
    const token = getToken();

    if (opts.all) {
      const zoneId = await resolveZoneId(token, opts.zone, urls);

      const answer = await prompt(
        pc.yellow('Warning: ') + `This will purge the entire cache for zone ${pc.cyan(zoneId)}.\n` +
        'Type ' + pc.bold('yes') + ' to confirm: '
      );

      if (answer.trim().toLowerCase() !== 'yes') {
        console.log(pc.dim('Cancelled.'));
        process.exit(0);
      }

      process.stdout.write(pc.dim('Purging everything... '));
      await purgeEverything(token, zoneId);
      console.log(pc.green('done'));
      console.log(pc.green('✓') + ' Entire zone cache purged.');
      return;
    }

    if (urls.length === 0) {
      console.error(pc.red('Error:') + ' No URLs provided.');
      console.error('  Usage: cfpurge <url> [url2] [url3]...');
      console.error('  Or:    cfpurge --all  (purge the entire zone)');
      process.exit(1);
    }

    // Validate URLs
    const invalid = urls.filter(u => {
      try { new URL(u); return false; } catch { return true; }
    });

    if (invalid.length > 0) {
      console.error(pc.red('Error:') + ' Invalid URL(s): ' + invalid.join(', '));
      console.error('  URLs must be fully qualified (e.g. https://example.com/file.js)');
      process.exit(1);
    }

    const zoneId = await resolveZoneId(token, opts.zone, urls);

    console.log(`Purging ${pc.cyan(String(urls.length))} URL${urls.length === 1 ? '' : 's'} from zone ${pc.dim(zoneId)}...`);
    for (const url of urls) {
      console.log(`  ${pc.dim('→')} ${url}`);
    }

    await purgeFiles(token, zoneId, urls);

    console.log(pc.green('✓') + ` Done. Cloudflare will re-fetch these files on the next request.`);
  });

// cfpurge zones
program
  .command('zones')
  .description('List all Cloudflare zones and their IDs')
  .action(async () => {
    const token = getToken();

    console.log(pc.dim('Fetching zones...'));
    const zones = await listZones(token);

    if (zones.length === 0) {
      console.log('No zones found for this API token.');
      return;
    }

    const maxName = Math.max(...zones.map(z => z.name.length));

    console.log('');
    for (const zone of zones) {
      const status = zone.status === 'active' ? pc.green('active') : pc.yellow(zone.status);
      console.log(`  ${pc.bold(zone.name.padEnd(maxName))}  ${pc.dim(zone.id)}  ${status}`);
    }
    console.log('');
    console.log(pc.dim(`${zones.length} zone${zones.length === 1 ? '' : 's'} total`));
  });

program.parseAsync(process.argv).catch(err => {
  console.error(pc.red('Error:') + ' ' + (err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
