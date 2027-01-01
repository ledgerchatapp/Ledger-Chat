/**
 * lib/ops/sms.ts (server only): one SMS to the phone of the operator, through Twilio (1 Jan 2027).
 *
 * It exists because a notification of the browser can be lost without anybody knowing (233 in two days, 25 Dec 2026). The
 * number lives only in the environment: not in the code, not in the log and not in an error. The text is ours and short: no
 * words of a person, no address, and no link, because some operators in Europe drop an SMS that has one.
 */
const PHONE = /^\+[1-9]\d{7,14}$/;
/** People write their number with spaces and brackets: +40 (700) 000 000. */
const phoneOf = (v: string | undefined): string => (v ?? '').replace(/[\s().-]/g, '');
/**
 * Who it comes from: a service of messages of Twilio, one of its numbers, or a name of up to 11 letters. In Romania it has to
 * be a name: its operators do not take a number from abroad (Twilio's page of the country, read 1 Jan 2027).
 */
function sender(v: string | undefined): Record<string, string> | null {
  const from = (v ?? '').trim();
  if (/^MG[0-9a-f]{32}$/i.test(from)) return { MessagingServiceSid: from };
  if (PHONE.test(phoneOf(from))) return { From: phoneOf(from) };
  return /^(?=.*[a-z])[a-z0-9 ]{1,11}$/i.test(from) ? { From: from } : null;
}
export const smsConfigured = (): boolean =>
  PHONE.test(phoneOf(process.env.SUPPORT_ALERT_PHONE)) && !!process.env.TWILIO_ACCOUNT_SID && !!process.env.TWILIO_AUTH_TOKEN && !!sender(process.env.TWILIO_FROM);
const LIMIT_MS = 5_000, AGAIN_MS = 800;

/** Letters of the SMS alphabet only: one «á» turns 160 characters into 70, and a message into two. */
export const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '').slice(0, 160);

/**
 * True when Twilio took it, which is not yet that it arrived: its own log says that. Never throws; the reason of a failure is a
 * code, never the number. A failure that can pass is tried once more: two notices are better than none.
 */
export async function smsOperator(text: string, wait: (ms: number) => Promise<unknown> = (ms) => new Promise((ok) => setTimeout(ok, ms))): Promise<{ sent: boolean; why?: string }> {
  if (!smsConfigured()) return { sent: false, why: 'not configured' };
  const first = await once(text); if (first.sent || !first.passes) return { sent: first.sent, ...(first.why ? { why: first.why } : {}) };
  await wait(AGAIN_MS);
  const { sent, why } = await once(text); return { sent, ...(why ? { why } : {}) };
}

async function once(text: string): Promise<{ sent: boolean; why?: string; passes?: boolean }> {
  const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const body = new URLSearchParams({ To: phoneOf(process.env.SUPPORT_ALERT_PHONE), Body: plain(text), ...sender(process.env.TWILIO_FROM) });
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST', body, signal: AbortSignal.timeout(LIMIT_MS),
      headers: { Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN!.trim()}`).toString('base64')}` },
    });
    if (res.ok) return { sent: true };
    const code = Number((await res.json().catch(() => null) as { code?: unknown } | null)?.code);
    return { sent: false, why: `Twilio ${res.status}${Number.isInteger(code) ? ` (${code})` : ''}`, passes: res.status === 429 || res.status >= 500 };
  } catch (e) {
    return { sent: false, why: (e as Error)?.name === 'TimeoutError' ? 'Twilio took too long' : 'Twilio could not be reached', passes: true };
  }
}
