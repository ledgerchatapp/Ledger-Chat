/**
 * The page of the direct link (app/direct), kept on this device so that it opens when there is no internet, which is when it is wanted.
 * Until 28 Dec 2026 only whoever had opened it before had it.
 */
import { serviceWorkerUrl } from '@/lib/pwa/sw-url';

export const DIRECT = '/direct';

/** This browser can make the link: it has a camera to ask for, and connections between devices. */
export const canLink = (): boolean => typeof RTCPeerConnection !== 'undefined' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

interface Connection { saveData?: boolean; effectiveType?: string; type?: string }
/** Some files that may never be used: not on somebody's mobile data, nor on a slow network. */
export const mayFetch = (c: Connection | undefined = (navigator as Navigator & { connection?: Connection }).connection): boolean =>
  !c || (!c.saveData && c.type !== 'cellular' && !/(^|-)(2g|3g)$/.test(c.effectiveType ?? ''));

/** Asks the service worker for it (public/sw.js, NEARBY). It keeps it once for each build, and does nothing when it has it. */
export async function keepDirect(register = false): Promise<void> {
  const sw = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker;
  if (!sw || navigator.onLine === false || !canLink()) return;
  try {
    if (register) await sw.register(serviceWorkerUrl(), { scope: '/' });
    (await sw.ready).active?.postMessage({ type: 'NEARBY', page: DIRECT });
  } catch { /* the next time */ }
}

/** It is here, whole: the way to it is offered only then. */
export async function directHere(): Promise<boolean> {
  try { return canLink() && typeof caches !== 'undefined' && !!(await caches.match(DIRECT)); } catch { return false; }
}
