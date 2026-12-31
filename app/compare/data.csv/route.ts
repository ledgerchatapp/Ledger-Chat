import { asCsv } from '@/lib/seo/compare';

/** The table of /compare for a spreadsheet (lib/seo/compare.ts). */
export const dynamic = 'force-static';
export const GET = () => new Response(asCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="private-messengers.csv"', 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*', 'X-Robots-Tag': 'noindex' } });
