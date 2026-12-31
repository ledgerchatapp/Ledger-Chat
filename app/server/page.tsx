/**
 * /server: who runs this server and what it can see, on one that is not ledgerchat.org (lib/site/self-host.ts, selfhost/README.md).
 * It stands where the landing and the legal pages of ledgerchat.org would be. On ledgerchat.org it does not exist.
 *
 * Each line is what docs/protocol/WIRE_SPEC.md §8, relay/README.md and docs/TRUST.md say. A line that is no longer true there is a bug here.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LdSystemPage } from '@/components/ledger-ds/SystemPage';
import { TakeInvitation } from '@/components/selfhost/TakeInvitation';
import { getT } from '@/lib/i18n/server';
import { byInvitation } from '@/lib/selfhost/access';
import { selfHost } from '@/lib/site/self-host';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'This server', robots: { index: false, follow: false } };

/** What whoever runs it wrote in selfhost/.env. Text, whatever it is: React writes it as text. */
const said = (v: string | undefined, most: number) => (v ?? '').replace(/\s+/g, ' ').trim().slice(0, most);

export default async function ServerPage() {
  const at = selfHost();
  if (!at) notFound();
  const t = await getT(), host = new URL(at).host;
  const operator = said(process.env.SELF_HOST_OPERATOR, 80), contact = said(process.env.SELF_HOST_CONTACT, 200);
  const mail = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contact);
  const sees = [
    t('Which accounts and devices share a conversation, and when each one writes'),
    t('The network address of whoever is connected'),
    t('The names, photos, contacts and blocks you save'),
    t('What is written in public communities and in Status'),
    t('How large each file is and when it was sent'),
  ];
  const never = [
    t('What you write in private chats, groups and private communities'),
    t('What is inside the files you send there'),
    t('The keys of your account, which stay on your device'),
  ];
  const others = [
    t('Apple, Google, Mozilla or Microsoft, if you turn on alerts: that there is one for your device, and nothing of what it says'),
    t('The site of a link that is sent in a chat, asked by this server to make its preview'),
  ];
  const list = (title: string, lines: string[]) => (
    <section className="mt-6 text-left">
      <h2 className="ld-body" style={{ fontWeight: 600 }}>{title}</h2>
      <ul className="ld-meta !mt-2 list-disc space-y-1.5 pl-5" style={{ fontSize: 15, lineHeight: '22px' }}>
        {lines.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </section>
  );
  return (
    <LdSystemPage
      testId="server-page"
      title={t('This server')}
      text={operator
        ? t('{host} is run by {operator}, with the software of Ledger Chat. The Ledger Chat project does not run it and cannot see it.', { host, operator })
        : t('Whoever runs {host} has not said who they are. The Ledger Chat project does not run it and cannot see it.', { host })}
      action={{ label: t('Go to the chat'), href: '/chat' }}
      foot={byInvitation() ? t('To open an account you need an invitation from whoever runs it.') : t('Anyone can open an account here.')}
    >
      <TakeInvitation />
      {contact ? <p className="ld-meta" style={{ marginTop: 8 }}>{t('Contact')}: {mail ? <a className="underline underline-offset-2" href={`mailto:${contact}`}>{contact}</a> : contact}</p> : null}
      {list(t('What it can see'), sees)}
      {list(t('What it cannot see'), never)}
      {list(t('Who else is told something'), others)}
      <p className="ld-meta text-left" style={{ fontSize: 15, lineHeight: '22px', marginTop: 24 }}>
        {t('The app itself comes from this server, so whoever runs it could give you another one. Use the server of somebody you trust.')}
      </p>
    </LdSystemPage>
  );
}
