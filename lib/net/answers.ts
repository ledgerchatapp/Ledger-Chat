/**
 * Whether our server answers now. `navigator.onLine` says «no» on some computers that do have a network (a virtual machine, some VPN), so
 * before something is left waiting for the network, it is asked.
 */
export async function serverAnswers(ms = 2_500, ask: typeof fetch = fetch): Promise<boolean> {
  try { return (await ask('/api/ping?n=net', { cache: 'no-store', signal: AbortSignal.timeout(ms) })).ok; } catch { return false; }
}
