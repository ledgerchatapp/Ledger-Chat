/**
 * The app's screens, drawn in HTML and CSS on the display of a render or of a photograph of a phone in a hand (PhotoMockup).
 * Each display holds two: what the people in the conversation see, and what everyone else does (TWO_SIDES in lib/landing/home.ts).
 * The switch of the page (SideSwitch) shows one or the other, in CSS alone. They show the product as it looks and never carry
 * real data: no addresses, hashes or token names. The QR code is the app's own (BrandedQr), pointing to the site.
 */
import { words } from '@/lib/theme/colours';
import React from 'react';
import p from './phones.module.css';
import { BrandedQr } from '@/components/chat/profile/BrandedQr';
import { TokenLogo } from '@/components/tokens/TokenLogo';
import type { HOME_COPY } from '@/lib/landing/home';
import { DeviceScreen, PhotoMockup } from './PhotoMockup';
import { getT } from '@/lib/i18n/server';

/** As the page passes them: already in the reader's language. */
type Words = (typeof HOME_COPY)['SCREENS'];
type Sides = (typeof HOME_COPY)['TWO_SIDES'];
type Sealed = keyof Words['sealed'];

const Lock = ({ size = 11 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5.2a3.5 3.5 0 0 1 7 0V7M3.5 7h9v6.5h-9z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
);
const Eye = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8S4 3.7 8 3.7 14.5 8 14.5 8 12 12.3 8 12.3 1.5 8 1.5 8z" fill="none" stroke="currentColor" strokeWidth="1.4" /><circle cx="8" cy="8" r="1.9" fill="currentColor" /></svg>
);
const Check = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill={words('#6f9400')} /><path d="M4.8 8.2l2.1 2.1 4.3-4.6" fill="none" stroke={words('#fff9f2')} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Mic = () => <svg width="19" height="19" viewBox="0 0 24 24"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
const Cam = () => <svg width="19" height="19" viewBox="0 0 24 24"><rect x="3" y="7" width="12" height="10" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M15 11l6-3v8l-6-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>;
const End = () => <svg width="21" height="21" viewBox="0 0 24 24"><path d="M3 14c5-4.5 13-4.5 18 0l-2.5 2.5-3-1.5v-2.5c-2.5-1-4.5-1-7 0V15l-3 1.5z" fill="currentColor" /></svg>;
const Avatar = ({ t, tone = 0, size = 40 }: { t: string; tone?: number; size?: number }) => (
  <span className={p.av} data-tone={tone} style={{ width: size, height: size, fontSize: size * 0.36 }}>{t}</span>
);
const Keys = ({ small }: { small?: boolean }) => (
  <div className={p.callKeys} data-small={small ? '' : undefined} aria-hidden="true"><span><Mic /></span><span><Cam /></span><span className={p.endKey}><End /></span></div>
);

function AppBar({ title, back }: { title: string; back?: boolean }) {
  return <div className={p.appBar}>{back ? <span className={p.back} aria-hidden="true">‹</span> : null}<b>{title}</b></div>;
}

/** What crosses the network: the texture of the brand, and under it what is sealed and what is not. */
function Outside({ of, w, sides }: { of: Sealed; w: Words; sides: Sides }) {
  const row = w.sealed[of];
  return (
    <DeviceScreen dark>
      <div className={p.sealed}>
        <i className={p.rain} aria-hidden="true" />
        <dl className={p.sealedRows}>
          <div><dt>{row.words}</dt><dd data-k="sealed"><Lock size={12} />{sides.sealed}</dd></div>
          <div><dt>{row.size}</dt><dd data-k="visible"><Eye />{sides.visible}</dd></div>
        </dl>
      </div>
    </DeviceScreen>
  );
}

/** The two sides of one display, one over the other. */
export function TwoSides({ inside, outside }: { inside: React.ReactNode; outside: React.ReactNode }) {
  return <><div className={p.sideIn}>{inside}</div><div className={p.sideOut}>{outside}</div></>;
}

/* ── One conversation: a screen for each step ──────────────────────── */

async function Write({ w }: { w: Words }) {
  const t = await getT();
  return (
    <DeviceScreen>
      <div className={p.scr}>
        <AppBar title={w.team} back />
        <div className={p.thread}>
          <span className={`${p.mini} ${p.miniA}`}>{t('Contract signed on my side. Sending the deposit now.')}</span>
          <span className={`${p.mini} ${p.miniB} ${p.voice}`}><i aria-hidden="true">▶</i><span className={p.wave} aria-hidden="true" /><small>{w.voice}</small></span>
          <span className={`${p.mini} ${p.miniA} ${p.poll}`}>
            <b>{w.poll}</b>
            <span><i style={{ width: '75%' }} />{w.pollA}<em>3</em></span>
            <span><i style={{ width: '25%' }} />{w.pollB}<em>1</em></span>
          </span>
          <span className={`${p.mini} ${p.miniB}`}>{w.reply}</span>
        </div>
        <div className={p.e2eFoot}><Lock />{' '}{t('Messages are end-to-end encrypted')}</div>
      </div>
    </DeviceScreen>
  );
}

async function Send({ w }: { w: Words }) {
  const t = await getT();
  return (
    <DeviceScreen>
      <div className={p.scr}>
        <AppBar title={w.team} back />
        <div className={p.thread}>
          <span className={`${p.mini} ${p.miniA}`}>{t('Can you send the final cut?')}</span>
          <div className={`${p.fileCard} ${p.fileMe}`}>
            <span className={p.fileIcon} aria-hidden="true" />
            <span className={p.fileMain}>
              <b>{t('final-cut.mov')}</b>
              <span><Lock />{' '}{t('14.2 GB, encrypting on this device')}</span>
              <span className={p.bar}><i style={{ width: '62%' }} /></span>
            </span>
          </div>
          <span className={`${p.mini} ${p.miniA}`}>{t('And the dataset is here.')}</span>
          <div className={p.fileCard}>
            <span className={p.fileIcon} aria-hidden="true" />
            <span className={p.fileMain}><b>{t('survey-2026.zip')}</b><span><Lock />{' '}{t('3.8 GB, end-to-end encrypted')}</span></span>
            <span className={p.dl} aria-hidden="true">↓</span>
          </div>
        </div>
      </div>
    </DeviceScreen>
  );
}

async function Call() {
  const t = await getT();
  return (
    <DeviceScreen dark>
      <div className={`${p.scr} ${p.callScr}`}>
        <div className={p.callTop}><Lock />{' '}{t('Encrypted in transit, device to device')}</div>
        <div className={p.callWho}>
          <span className={p.callRing}><Avatar t="J" tone={2} size={104} /></span>
          <b>{t('Jonas')}</b>
          <span>{t('Video call, 04:12')}</span>
        </div>
        <Keys />
      </div>
    </DeviceScreen>
  );
}

async function Vanish() {
  const t = await getT();
  return (
    <DeviceScreen>
      <div className={p.scr}>
        <AppBar title={t('Rafael')} back />
        <div className={p.timer}>
          <b className={p.sheetTitle}>{t('Disappearing messages')}</b>
          <ul className={p.options}>
            {['Off', '5 minutes', '1 hour', '1 day'].map((o) => <li key={o} data-on={o === '1 hour'}>{t(o)}<i /></li>)}
          </ul>
        </div>
        <div className={p.thread}>
          <span className={p.sysNote}>{t('Messages disappear 1 hour after they are read')}</span>
          <span className={`${p.mini} ${p.miniA}`}>{t('The door code is in the note.')}</span>
          <span className={`${p.mini} ${p.miniB}`}>{t('Got it. Deleting soon.')}</span>
        </div>
      </div>
    </DeviceScreen>
  );
}

/** The phone of «One conversation»: four screens in one display, the one of the step being read on top (ScrollMotion). */
export async function TalkPhone({ w, sides, label }: { w: Words; sides: Sides; label: string }) {
  const scenes: [Sealed, React.ReactNode][] = [['message', <Write key="w" w={w} />], ['upload', <Send key="s" w={w} />], ['call', <Call key="c" />], ['vanish', <Vanish key="v" />]];
  return (
    <PhotoMockup id="iphone-18-pro" size="device" label={label}>
      {scenes.map(([of, el]) => (
        <div key={of} className={p.scene}><TwoSides inside={el} outside={<Outside of={of} w={w} sides={sides} />} /></div>
      ))}
    </PhotoMockup>
  );
}

/* ── A group call, on three phones ─────────────────────────────────── */

const PEOPLE = [['A', 1, 'Amara'], ['J', 2, 'Jonas'], ['M', 3, 'Mei'], ['R', 5, 'Rafael']] as const;

async function GroupScreen({ w, view }: { w: Words; view: 'share' | 'grid' | 'speaker' }) {
  const t = await getT();
  const tile = ([i, tone, name]: (typeof PEOPLE)[number], speaking = false) => (
    <span key={i} className={p.tile} data-tone={tone} data-speaking={speaking ? '' : undefined}><Avatar t={i} tone={tone} size={view === 'grid' ? 46 : 34} /><small>{t(name)}</small></span>
  );
  return (
    <DeviceScreen dark>
      <div className={`${p.scr} ${p.groupScr}`} data-view={view}>
        <div className={p.groupHead}><b>{w.team}</b><span>{w.inCall} · 4</span></div>
        {view === 'share' ? (
          <div className={p.shared}>
            <div className={p.doc} aria-hidden="true"><b>{w.doc}</b><i /><i /><i /><span><u /><u /><u /><u /></span></div>
            <small>{w.sharing}</small>
          </div>
        ) : null}
        {view === 'speaker' ? <div className={p.speaker} data-speaking=""><Avatar t="A" tone={1} size={92} /><small>{t('Amara')}</small></div> : null}
        <div className={p.tiles}>{(view === 'speaker' ? PEOPLE.slice(1) : PEOPLE).map((x) => tile(x, view === 'grid' && x[0] === 'A'))}</div>
        <Keys small />
      </div>
    </DeviceScreen>
  );
}

export async function GroupPhones({ w, sides, label }: { w: Words; sides: Sides; label: string }) {
  const out = <Outside of="group" w={w} sides={sides} />;
  return (
    <div className={p.trio} role="img" aria-label={label} data-reveal="">
      {(['grid', 'share', 'speaker'] as const).map((v) => (
        <div key={v} aria-hidden="true"><PhotoMockup id="iphone-18-pro" size="trio"><TwoSides inside={<GroupScreen w={w} view={v} />} outside={out} /></PhotoMockup></div>
      ))}
    </div>
  );
}

/* ── In a hand ─────────────────────────────────────────────────────── */

async function Pay() {
  const t = await getT();
  return (
    <DeviceScreen>
      <div className={`${p.scr} ${p.sheetScr}`}>
        <AppBar title={t('Jonas')} back />
        <div className={p.thread}>
          <span className={`${p.mini} ${p.miniA}`}>{t('The invoice is in your inbox.')}</span>
          <span className={`${p.mini} ${p.miniB}`}>{t('Paying now.')}</span>
        </div>
        <div className={p.sheet}>
          <i className={p.grab} />
          <b className={p.sheetTitle}>{t('Send privately')}</b>
          <div className={p.amount}><TokenLogo symbol="cUSDC" size={26} />25.00 <small>{t('cUSDC')}</small></div>
          <div className={p.toRow}><Avatar t="J" tone={2} size={30} /><span><b>{t('Jonas')}</b><span className={p.verified}><Check />{' '}{t('Address verified for this chat')}</span></span></div>
          <div className={p.kvList}>
            <div><span>{t('Amount')}</span><b>{t('Hidden on the network')}</b></div>
            <div><span>{t('Recipient')}</span><b>{t('Hidden on the network')}</b></div>
            <div><span>{t('Network fee')}</span><b>{t('Paid publicly')}</b></div>
          </div>
          <span className={p.sendBtn}>{t('Send privately')}</span>
        </div>
      </div>
    </DeviceScreen>
  );
}

async function Profile() {
  const t = await getT();
  return (
    <DeviceScreen>
      <div className={p.scr}>
        <AppBar title={t('Profile')} />
        <div className={p.profile}>
          <Avatar t="AM" tone={1} size={76} />
          <b className={p.profName}>{t('Amara')}</b>
          <span className={p.handle}>{t('@amara')}</span>
          <div className={p.qrCard}>
            <div className={p.qrBox}><BrandedQr value="https://ledgerchat.org" title={t('QR code for ledgerchat.org')} /></div>
            <span>{t('Scan to start a private chat')}</span>
          </div>
          <div className={p.kvList}><div><span>{t('Phone number')}</span><b>{t('Not needed')}</b></div></div>
        </div>
      </div>
    </DeviceScreen>
  );
}

const HANDS = {
  pay: { photo: 'hand-front', el: Pay, label: 'A hand holding a phone sending a private payment inside a conversation' },
  you: { photo: 'hand-tilt', el: Profile, label: 'A hand holding a phone with a Ledger Chat profile: an @username and a QR code, without a phone number' },
} as const;

export async function HandPhone({ of, w, sides }: { of: keyof typeof HANDS; w: Words; sides: Sides }) {
  const t = await getT();
  const { photo, el: El, label } = HANDS[of];
  return <PhotoMockup id={photo} label={t(label)}><TwoSides inside={<El />} outside={<Outside of={of} w={w} sides={sides} />} /></PhotoMockup>;
}

/** The direct link: two phones side by side, and a line between them that goes through nobody (DIRECT_CHAPTER). */
export async function DirectPhones({ w, sides, label }: { w: Words; sides: Sides; label: string }) {
  const t = await getT();
  const side = (who: string, mine: boolean) => (
    <PhotoMockup id="iphone-18-pro" size="trio">
      <TwoSides
        inside={<DeviceScreen><div className={p.scr}><AppBar title={who} /><div className={p.thread}><span className={`${p.mini} ${mine ? p.miniB : p.miniA}`}>{t('See you at ten.')}</span></div></div></DeviceScreen>}
        outside={<Outside of="message" w={w} sides={sides} />}
      />
    </PhotoMockup>
  );
  return <div className={p.pair} role="img" aria-label={label} data-reveal=""><div aria-hidden="true">{side(t('Jonas'), true)}</div><i aria-hidden="true" /><div aria-hidden="true">{side(t('Amara'), false)}</div></div>;
}
