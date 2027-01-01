/**
 * The conversation at the top of the page, on the display of an iPhone 18 Pro render (PhotoMockup, lib/landing/devices.ts), which
 * grows a little as the page scrolls (ScrollMotion, data-zoom). For the two people it reads as words and an amount; for everyone
 * else, as hexadecimal of the same length and a proof. Both are always in the same place, so turning the page (SideSwitch) never
 * moves anything.
 *
 * Since 28 Dec 2026 it runs on the server: the page's one switch turns it, in CSS, and nothing of it is downloaded as a script.
 * When the page opens it shows its other side for a moment and then the words, once (phones.module.css, .opens).
 */
import { words } from '@/lib/theme/colours';
import React from 'react';
import p from './phones.module.css';
import { DeviceScreen, PhotoMockup } from './PhotoMockup';
import type { HERO_THREAD } from '@/lib/landing/chapters';
import { getT } from '@/lib/i18n/server';
import { TokenLogo } from '@/components/tokens/TokenLogo';

type Thread = typeof HERO_THREAD;

/** Hexadecimal of the same length as the text, always the same for the same text. A drawing of ciphertext, not one. */
function hexOf(text: string): string {
  let h = 2166136261, out = '';
  for (let i = 0; i < text.length * 0.9; i++) { h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0; out += (h >>> 11 & 15).toString(16); }
  return out;
}

function Bubble({ from, text, n }: { from: string; text: string; n: number }) {
  return (
    <div className={`${p.bubble} ${from === 'a' ? p.bubbleA : p.bubbleB}`} style={{ '--n': n } as React.CSSProperties}>
      <span className={`${p.sideIn} ${p.opens}`}>{text}</span>
      <span className={`${p.sideOut} ${p.shuts} ${p.cipher}`} aria-hidden="true">{hexOf(text)}</span>
    </div>
  );
}

export async function HeroConversation({ thread }: { thread: Thread }) {
  const t = await getT();
  const { people, messages, payment, after, observer } = thread;
  return (
    <div data-zoom="">
      <PhotoMockup id="iphone-18-pro" size="device" priority>
        <DeviceScreen>
          <figure className={p.conv} aria-label={t('A conversation in Ledger Chat with a private payment')}>
            <div className={p.convHead}>
              <span className={p.avatars} aria-hidden="true"><span className={p.avatar}>{people.a[0]}</span><span className={p.avatar}>{people.b[0]}</span></span>
              <span>
                <span className={p.convTitle}>{t('{a} and {b}', { a: people.a, b: people.b })}</span>
                <span className={p.convMeta}>
                  <span className={p.sideIn}>
                    <svg width="10" height="10" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5.2a3.5 3.5 0 0 1 7 0V7M3.5 7h9v6.5h-9z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
                    {t('MLS, end-to-end encrypted')}
                  </span>
                  <span className={p.sideOut}>{t('Seen from outside: {message}', { message: observer.message })}</span>
                </span>
              </span>
            </div>

            <div className={p.convBody}>
              {messages.map((m, i) => <Bubble key={i} n={i} from={m.from} text={m.text} />)}
              <div className={p.pay}>
                <div className={p.sideIn}>
                  <div className={p.payTop}><span>{payment.note}</span></div>
                  <div className={p.payAmount}><TokenLogo symbol="cUSDC" size={28} className={p.payLogo} />{payment.amount}</div>
                  <div className={p.payNote}>{t('On Aztec Alpha. Amount and recipient stay private.')}</div>
                </div>
                <div className={p.sideOut}>
                  <div className={p.payTop}>
                    <span className={p.verifiedLine}>
                      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor" /><path d="M4.8 8.2l2.1 2.1 4.3-4.6" fill="none" stroke={words('#fff9f2')} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      {observer.proof}
                    </span>
                  </div>
                  <dl className={p.payFields}>
                    {observer.fields.map((f) => <div key={f.k}><dt>{f.k}</dt><dd>{f.v}</dd></div>)}
                  </dl>
                </div>
              </div>
              <Bubble from={after.from} n={3} text={after.text} />
            </div>
            <div className={p.composer} aria-hidden="true">
              <span className={p.cRound}><svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg></span>
              <span className={p.cField}>{t('Message')}</span>
              <span className={`${p.cRound} ${p.cInk}`}><svg width="15" height="15" viewBox="0 0 16 16"><path d="M8 2.5a2 2 0 0 0-2 2v4a2 2 0 0 0 4 0v-4a2 2 0 0 0-2-2zM4 8a4 4 0 0 0 8 0M8 12v2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg></span>
            </div>
          </figure>
        </DeviceScreen>
      </PhotoMockup>
    </div>
  );
}
