import { t } from '@/lib/i18n/runtime';
/** The words of public/wake-sw.js in the language of this page. A worker that is woken has no page to ask. */
export async function keepWakeWords(): Promise<void> {
  const words = { newMessage: t('New message'), open: t('Open Ledger Chat to read it.'), call: t('Incoming call'), answer: t('Open Ledger Chat to answer.'), missed: t('Missed call') };
  try { await (await caches.open('hl-i18n')).put('/__i18n/wake', new Response(JSON.stringify(words), { headers: { 'content-type': 'application/json' } })); } catch { /* storage closed: English */ }
}
