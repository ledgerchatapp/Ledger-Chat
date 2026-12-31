/**
 * lib/seo/pages/types.ts: the pages that answer what people ask a search engine (/compare and /guides, 31 Dec 2026).
 *
 * Each one is data, in English and in Spanish side by side, so that nobody changes one and forgets the other. They are not written in the
 * other three languages: a page of advice translated and read by nobody is worth less than none (docs/seo/ESTADO.md). No interface text
 * lives here, so they are not in the dictionaries of lib/i18n.
 *
 * Every sentence about Ledger Chat falls under a row of lib/landing/claims.ts; every sentence about another app has its source beside it
 * (lib/seo/compare.ts). test/unit/seo/reading-pages.test.ts checks what a machine can check of that.
 */
export type Reading = 'en' | 'es';
export type Said = Readonly<Record<Reading, string>>;
export const say = (en: string, es: string): Said => ({ en, es });

export type TopicId = 'signup' | 'private' | 'calls' | 'browser' | 'files';
export type AppId = 'ledger-chat' | 'whatsapp' | 'telegram' | 'signal' | 'discord' | 'session' | 'simplex';

/** The inline marks are those of the documentation: **bold**, `code` and [words](/address). */
export type Block =
  | { t: 'p'; text: Said }
  | { t: 'ul'; items: readonly Said[] }
  | { t: 'steps'; items: readonly { title: Said; text: Said }[] }
  | { t: 'table'; head: readonly Said[]; rows: readonly (readonly Said[])[] }
  /** A text to take away: the message for the group that moves. */
  | { t: 'quote'; text: Said }
  /** One row of the comparison, app by app, with its sources. */
  | { t: 'topic'; topic: TopicId }
  /** What our server can and cannot read, from lib/privacy/server-sees.ts: the same list that Settings shows. */
  | { t: 'sees' };

export interface Section { id: string; title: Said; blocks: readonly Block[] }

export interface ReadingPage {
  /** With no language: '/guides/send-large-files-encrypted'. */
  path: string;
  /** For the result of the search engine, without the name of the site. */
  title: Said;
  description: Said;
  h1: Said;
  /** The answer, first and whole: who reads nothing else leaves with it. */
  answer: readonly Said[];
  /** Two columns, Ledger Chat and this app, on every topic. */
  against?: Exclude<AppId, 'ledger-chat'>;
  sections: readonly Section[];
  /** When the other thing is the better choice. Every page has it. */
  notFor: { title: Said; items: readonly Said[] };
  faq: readonly { q: Said; a: Said }[];
  /** The day a person last read it against its sources. Not the day of a deployment. */
  updated: string;
  /** Other pages of this kind, by address. */
  related: readonly string[];
}
