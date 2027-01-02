/**
 * lib/support/alert.ts (server only): a ticket reaches the phone of the operator the moment it is made (1 Jan 2027).
 *
 * By two ways at once, so that one that is lost is not the only one: a notification of Ledger Chat to the accounts of
 * OPS_ALERT_WALLETS, which opens the panel, and an SMS (lib/ops/sms.ts) or, without one, an email to OPS_ALERT_EMAIL. The
 * notification and the email need nobody new. That the service of a browser took a notification does not say that the phone
 * rang, so it is never the reason not to use the other. They carry the reference, what it is about and how urgent it is, and never the words, the
 * email or the account of the person: an alert is read by whoever holds the phone.
 */
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { logger } from '@/lib/logger';
import { smsOperator, smsConfigured } from '@/lib/ops/sms';

/** In the language of the operator, as the rest of their notices (lib/ops/watch.ts). */
const ABOUT: Record<string, string> = { abuse: 'abuso', child_safety: 'menor en riesgo', account: 'cuenta', payments: 'pagos', bug: 'algo no funciona', appeal: 'apelación', other: 'otro tema' };
/** Somebody who opens tickets without end costs a few SMS and not hundreds. What is urgent has its own count. */
export const SMS_PER_HOUR = 20;
/** An inbox with a hundred notices is not read either. The tickets are all in the panel. */
export const EMAILS_PER_HOUR = 30;

const PANEL = '/operator?tab=tickets';

export interface AlertTicket { ref: string; category: string; priority: string; byEmail?: boolean }

export function alertText(event: string, t: AlertTicket): { title: string; body: string } {
  const urgent = t.priority === 'urgent';
  return {
    title: `${urgent ? 'URGENTE: ' : ''}${event === 'SUPPORT_REPLY' ? 'Nueva respuesta en' : 'Nuevo ticket'} ${t.ref}`,
    body: `${ABOUT[t.category] ?? 'otro tema'}${t.byEmail ? ', por correo' : ''}${t.priority === 'high' ? ', prioridad alta' : ''}`,
  };
}

async function push(msg: { title: string; body: string }): Promise<boolean> {
  const wallets = (process.env.OPS_ALERT_WALLETS ?? '').split(/[\s,;]+/).filter((w) => /^0x[0-9a-f]{40}$/i.test(w));
  if (!wallets.length) return false;
  const { notifyOwnDevices } = await import('@/lib/push/notifyOwnDevices');
  return (await Promise.all(wallets.map((w) => notifyOwnDevices(w, { ...msg, url: PANEL, ttl: 86_400 })))).some(Boolean);
}

async function sms(msg: { title: string; body: string }, urgent: boolean): Promise<{ sent: boolean; why?: string }> {
  if (!smsConfigured()) return { sent: false, why: 'not configured' };
  const room = await checkRateLimit(urgent ? 'urgent' : 'all', { max: SMS_PER_HOUR, windowSec: 3600, prefix: 'rl:support-sms' });
  return room.allowed ? smsOperator(`Ledger Chat. ${msg.title} (${msg.body}). Abre el panel del operador.`) : { sent: false, why: 'limit of the hour' };
}

async function mail(msg: { title: string; body: string }, urgent: boolean): Promise<boolean> {
  const to = (process.env.OPS_ALERT_EMAIL ?? '').trim();
  if (!/^[^\s@]+@[^\s@]+$/.test(to) || !process.env.RESEND_API_KEY) return false;
  const room = await checkRateLimit(urgent ? 'urgent' : 'all', { max: EMAILS_PER_HOUR, windowSec: 3600, prefix: 'rl:support-notice' });
  if (!room.allowed) return false;
  const { sendOperatorAlert } = await import('@/lib/email');
  await sendOperatorAlert(to, { ...msg, path: PANEL }); return true;
}

/** Never throws: a ticket is a ticket although nobody could be told. What did not arrive is said in the log. */
export async function alertOperator(event: string, t: AlertTicket): Promise<{ push: boolean; sms: boolean; email: boolean }> {
  const msg = alertText(event, t); const urgent = t.priority === 'urgent';
  // Without Twilio the email leaves with the notification, and does not wait for an SMS that will not be.
  const other = async (): Promise<{ sms: boolean; email: boolean; why?: string }> => {
    const s = await sms(msg, urgent).catch(() => ({ sent: false, why: 'failed' }));
    return s.sent ? { sms: true, email: false } : { sms: false, email: await mail(msg, urgent).catch(() => false), why: s.why };
  };
  const [p, o] = await Promise.all([push(msg).catch(() => false), other()]);
  // Said as a warning: production drops the lines of information (removeConsole, next.config.js).
  if (!p && !o.sms && !o.email) logger.warn('support alert reached nobody', { ref: t.ref, sms: o.why ?? null });
  else if (!p) logger.warn('support alert: no device took the notification', { ref: t.ref, sms: o.sms, email: o.email });
  return { push: p, sms: o.sms, email: o.email };
}
