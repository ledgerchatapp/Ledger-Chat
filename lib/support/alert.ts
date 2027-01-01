/**
 * lib/support/alert.ts (server only): a ticket reaches the phone of the operator the moment it is made (1 Jan 2027).
 *
 * Both at once, so neither waits for the other: a notification to the accounts of OPS_ALERT_WALLETS, which opens the panel,
 * and an SMS (lib/ops/sms.ts). They carry the reference, what it is about and how urgent it is, and never the words, the
 * email or the account of the person: an SMS is read by whoever carries it. If neither leaves, an email to OPS_ALERT_EMAIL.
 */
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { logger } from '@/lib/logger';
import { smsOperator, smsConfigured } from '@/lib/ops/sms';

/** In the language of the operator, as the rest of their notices (lib/ops/watch.ts). */
const ABOUT: Record<string, string> = { abuse: 'abuso', child_safety: 'menor en riesgo', account: 'cuenta', payments: 'pagos', bug: 'algo no funciona', appeal: 'apelación', other: 'otro tema' };
/** Somebody who opens tickets without end costs a few SMS and not hundreds. What is urgent has its own count. */
export const SMS_PER_HOUR = 20;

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
  return (await Promise.all(wallets.map((w) => notifyOwnDevices(w, { ...msg, url: '/operator?tab=tickets' })))).some(Boolean);
}

async function sms(msg: { title: string; body: string }, urgent: boolean): Promise<{ sent: boolean; why?: string }> {
  if (!smsConfigured()) return { sent: false, why: 'not configured' };
  const room = await checkRateLimit(urgent ? 'urgent' : 'all', { max: SMS_PER_HOUR, windowSec: 3600, prefix: 'rl:support-sms' });
  return room.allowed ? smsOperator(`Ledger Chat. ${msg.title} (${msg.body}). Abre el panel del operador.`) : { sent: false, why: 'limit of the hour' };
}

async function mail(msg: { title: string; body: string }): Promise<boolean> {
  const to = (process.env.OPS_ALERT_EMAIL ?? '').trim();
  if (!/^[^\s@]+@[^\s@]+$/.test(to) || !process.env.RESEND_API_KEY) return false;
  const { sendOperatorAlert } = await import('@/lib/email');
  await sendOperatorAlert(to, msg); return true;
}

/** Never throws: a ticket is a ticket although nobody could be told. What did not arrive is said in the log. */
export async function alertOperator(event: string, t: AlertTicket): Promise<{ push: boolean; sms: boolean; email: boolean }> {
  const msg = alertText(event, t);
  const [p, s] = await Promise.all([push(msg).catch(() => false), sms(msg, t.priority === 'urgent').catch(() => ({ sent: false, why: 'failed' }))]);
  if (p || s.sent) return { push: p, sms: s.sent, email: false };
  const email = await mail(msg).catch(() => false);
  logger.warn('support alert reached no phone', { ref: t.ref, sms: s.why ?? null, email });
  return { push: false, sms: false, email };
}
