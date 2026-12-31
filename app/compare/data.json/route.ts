import { APPS, asRows, BEHIND, oldest } from '@/lib/seo/compare';

/** The table of /compare as data (lib/seo/compare.ts). */
export const dynamic = 'force-static';
export const GET = () => Response.json({
  name: 'Private messengers compared', page: 'https://ledgerchat.org/compare', licence: 'MIT', written_by: 'Ledger Chat, one of the apps compared',
  oldest_fact: oldest(), apps: APPS.length, rows: asRows(), what_ledger_chat_lacks: BEHIND.map((b) => b.en.replace(/\*\*|\[([^\]]+)\]\([^)]+\)/g, '$1')),
}, { headers: { 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*', 'X-Robots-Tag': 'noindex' } });
