import { escapeHtml } from '@/lib/security/escapeHtml';
import { LEGAL_ENTITY } from '@/lib/constants/legalEntity';

/**
 * The one letter every email of Ledger Chat is written on (docs/design/BRAND.md): paper, ink, and lime behind the thing you
 * came for. A table and inline styles, because that is what mail programs read. Nothing is asked of our server when it is
 * opened: most letters have no picture, and those of support carry theirs inside (lib/support/mail.ts attaches them). The
 * faces are used where the reader has them, and the device's own otherwise.
 */
const TEXT = "Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif";
const DISPLAY = "Martel,Georgia,'Times New Roman',serif", CODE = "'Geist Mono',ui-monospace,Menlo,Consolas,monospace";

export interface Letter {
  /** Small capitals over the title: what this is about. */
  label: string;
  title: string;
  /** Paragraphs, as plain text. */
  body: string[];
  /** The code to type, on lime. */
  code?: string;
  /** Name and value, in rows. */
  rows?: [string, string][];
  /** Said last, smaller: how long it lasts, what to do if it was not you. */
  notes?: string[];
  /** The language of the words, when it is not English. */
  lang?: string;
  /** The line a mail program shows beside the subject. */
  preview?: string;
  /** Our logo at the top. It travels inside the email: send it with the files of letterPictures(). */
  logo?: boolean;
  /** The reference of a ticket, on lime, between two bands of what the network sees of a conversation (BRAND.md, section 5). */
  ticket?: { label: string; ref: string };
  /** What a person wrote to the reader: larger, in ink, and with its own lines. */
  said?: string;
  /** "Legal notice", in the language of the letter. */
  legal?: string;
}

/** The pictures a letter names, by the id it names them with. In public/brand/ledger-chat/mail, 13 KB the three. */
export function letterPictures(l: Letter): string[] {
  return [...(l.logo ? ['mark'] : []), ...(l.ticket ? ['cipher-top', 'cipher-bottom'] : [])];
}
const picture = (id: string, w: number, h: number, alt: string, style: string) => `<img src="cid:${id}" width="${w}" height="${h}" alt="${alt}" style="display:block;border:0;outline:none;text-decoration:none;${style}">`;

/** Ink, the cipher, and in the middle the one thing that is lit. With pictures blocked it is a block of ink with the reference on lime. */
const ticketHtml = (t: { label: string; ref: string }) => `<tr><td style="padding:8px 0 26px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#141900">
<tr><td style="font-size:0;line-height:0">${picture('cipher-top', 560, 96, '', 'width:100%;height:auto')}</td></tr>
<tr><td style="padding:4px 30px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="background:#c8fa00;border-radius:16px;padding:20px 12px 22px;color:#141900">
<p style="margin:0 0 6px;font-size:12px;line-height:1.3;letter-spacing:.1em;text-transform:uppercase;color:#141900">${escapeHtml(t.label)}</p>
<p style="margin:0;font-family:${CODE};font-size:30px;line-height:1.15;font-weight:600;letter-spacing:.05em;white-space:nowrap;color:#141900">${escapeHtml(t.ref)}</p></td></tr></table></td></tr>
<tr><td style="font-size:0;line-height:0;padding-top:4px">${picture('cipher-bottom', 560, 70, '', 'width:100%;height:auto')}</td></tr></table></td></tr>`;

const LOGO = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 30px"><tr><td style="padding-right:10px">${picture('mark', 36, 36, '', '')}</td><td style="font-size:17px;font-weight:600;letter-spacing:-.02em;color:#141900">Ledger Chat</td></tr></table>`;
const p = (t: string, style: string) => `<p style="margin:0 0 14px;${style}">${escapeHtml(t)}</p>`;

export function letterHtml(l: Letter): string {
  return `<!doctype html><html lang="${escapeHtml(l.lang ?? 'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(l.title)}</title></head>
<body style="margin:0;padding:0;background:#f9f3ea;color:#141900;font-family:${TEXT}">${l.preview ? `
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(l.preview)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f9f3ea"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:${l.ticket ? 560 : 520}px;background:#fff9f2;border:1px solid #e8e8e6;border-radius:18px;overflow:hidden">
<tr><td style="padding:28px 30px 6px">${l.logo ? LOGO : '<p style="margin:0 0 26px;font-size:15px;font-weight:600">Ledger Chat</p>'}
<p style="margin:0 0 8px;font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#626554">${escapeHtml(l.label)}</p>
<h1 style="margin:0 0 18px;font-family:${DISPLAY};font-weight:400;font-size:32px;line-height:1.1;letter-spacing:-.04em">${escapeHtml(l.title)}</h1>
${l.body.map((t) => p(t, 'font-size:16px;line-height:1.55;color:#4b4f3b')).join('\n')}${l.said ? `
<p style="margin:0 0 20px;font-size:17px;line-height:1.6;color:#141900;word-break:break-word">${escapeHtml(l.said).replace(/\n/g, '<br>')}</p>` : ''}</td></tr>
${l.ticket ? ticketHtml(l.ticket) : ''}
${l.code ? `<tr><td style="padding:6px 30px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="background:#c8fa00;border-radius:14px;padding:22px 12px;font-family:${CODE};font-size:36px;font-weight:600;letter-spacing:.22em;color:#141900">${escapeHtml(l.code)}</td></tr></table></td></tr>` : ''}
${l.rows?.length ? `<tr><td style="padding:0 30px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${l.rows.map(([k, v]) => `<tr><td style="padding:9px 14px 9px 0;color:#626554;vertical-align:top;white-space:nowrap;border-top:1px solid #e8e8e6">${escapeHtml(k)}</td><td style="padding:9px 0;border-top:1px solid #e8e8e6;word-break:break-word">${escapeHtml(v)}</td></tr>`).join('')}</table></td></tr>` : ''}
${l.notes?.length ? `<tr><td style="padding:0 30px 14px">${l.notes.map((t) => p(t, 'font-size:13.5px;line-height:1.5;color:#626554')).join('\n')}</td></tr>` : ''}
<tr><td style="padding:16px 30px 22px;border-top:1px solid #e8e8e6;font-size:12.5px;color:#626554">${LEGAL_ENTITY.tradingName} · <a href="https://ledgerchat.org/docs/legal-notice" style="color:#626554">${escapeHtml(l.legal ?? 'Legal notice')}</a></td></tr>
</table></td></tr></table></body></html>`;
}

/** The same letter for a program that shows only text. */
export function letterText(l: Letter): string {
  return [l.title, '', ...l.body, ...(l.said ? ['', l.said] : []), ...(l.ticket ? ['', `${l.ticket.label}: ${l.ticket.ref}`] : []), ...(l.code ? ['', l.code] : []), ...(l.rows?.length ? ['', ...l.rows.map(([k, v]) => `${k}: ${v}`)] : []), ...(l.notes?.length ? ['', ...l.notes] : []), '', `${LEGAL_ENTITY.tradingName} · https://ledgerchat.org/docs/legal-notice`].join('\n');
}
