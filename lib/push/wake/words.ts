import { t } from '@/lib/i18n/runtime';
/** The words of public/wake-sw.js in the language of this page. A worker that is woken has no page to ask. */
export async function keepWakeWords(): Promise<void> {
  const words = {
    newMessage: t('New message'), open: t('Open Ledger Chat to read it.'), wrote: t('Wrote to you'), inGroup: t('New message in the group'),
    call: t('Incoming call'), answer: t('Open Ledger Chat to answer.'), yes: t('Answer'), no: t('Decline'), missed: t('Missed call'),
    taken: t('Attended on another device'), declined: t('Call declined'), inCall: t('Call in progress'),
    groupCall: t('Group call'), join: t('Tap to join.'), test: t('Alerts reach this device'), tested: t('This is the test you asked for.'),
  };
  try { await (await caches.open('hl-i18n')).put('/__i18n/wake', new Response(JSON.stringify(words), { headers: { 'content-type': 'application/json' } })); } catch { /* storage closed: English */ }
}
