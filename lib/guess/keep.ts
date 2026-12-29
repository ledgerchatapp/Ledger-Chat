/** The page of Guess me, kept on this device for when there is no internet, like the direct link (lib/direct/keep.ts, public/sw.js). */
import { serviceWorkerUrl } from '@/lib/pwa/sw-url';
import { GUESS_PATH } from './game';

/** On a machine of development the app takes its service workers away (components/layout/ClientLayout.tsx): none is put there. */
export async function keepGuess(): Promise<void> {
  const sw = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker;
  if (!sw || navigator.onLine === false || /^(?:localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return;
  try {
    await sw.register(serviceWorkerUrl(), { scope: '/' });
    (await sw.ready).active?.postMessage({ type: 'NEARBY', page: GUESS_PATH });
  } catch { /* the next time */ }
}
