'use client';
/** Settings, Linked devices, on a device that is new: who has told your contacts that it is still you (docs/design/SAME_PERSON.md). */
import React, { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { LdStatus } from '@/components/ledger-ds';
import { useMoment } from '@/components/chat/same-person/SamePersonSheets';
import { holdsAccount } from '@/hooks/useSamePerson';
import { answerNow } from '@/lib/same-person/later';
import { MY_DEVICES_EVENT, currentIds, myDevicesNow, samePersonOn, type MyDevices } from '@/lib/same-person/service';
import { PassportLink } from './PassportLink';

export function SamePersonCard({ address }: { address?: string | null }) {
  const t = useT(), moment = useMoment();
  const [mine, setMine] = useState<MyDevices | null>(null);
  const self = mine?.self ?? null;
  useEffect(() => {
    const read = () => setMine(samePersonOn() && address ? myDevicesNow(address) : null);
    read();
    // When the chat has worked it out, not a second and a half after something was said: with many chats that was too soon.
    window.addEventListener(MY_DEVICES_EVENT, read);
    return () => window.removeEventListener(MY_DEVICES_EVENT, read);
  }, [address]);
  // Only where the chat has looked at this device's account: that is where the passport would be linked.
  if (!mine || !address) return null;
  const here = currentIds()?.id;
  return (
    <div className="ld-card" style={{ padding: 16, margin: '0 0 16px' }} data-testid="same-person-self">
      {here ? <p className="ld-meta" style={{ margin: '0 0 12px' }}>{t('This device')} · <b>…{here.slice(-6)}</b></p> : null}
      {/* «Not now» left no place to answer, and the other device waits for it. */}
      {holdsAccount(address) ? mine.asks.map((a) => <div key={a.id} style={{ margin: '0 0 16px' }} data-testid="same-person-waiting">
        <p className="ld-title" style={{ fontSize: 16, margin: '0 0 4px' }}>{a.refused ? t('It is not mine') : t('Is this new device yours?')}</p>
        <p className="ld-meta" style={{ margin: '0 0 8px' }}><b>{t('Device')} …{a.id.slice(-6)}</b> · {t('We noticed it on {date}. It can read what you are sent from now on.', { date: moment(a.at) })}</p>
        <button type="button" className="ld-btn ld-btn--secondary" onClick={() => answerNow(address.toLowerCase(), a.id)}>{t('Answer now')}</button>
      </div>) : null}
      {self ? <>
      <p className="ld-title" style={{ fontSize: 16, margin: '0 0 6px' }}>{t('Do your contacts know it is still you?')}</p>
      <LdStatus kind={self.by ? 'ok' : 'warn'}>{self.by ? t('Confirmed') : t('Not confirmed')}</LdStatus>
      <p className="ld-meta" style={{ margin: '6px 0 0' }}>{
        self.by === 'device' ? t('Your other device said that this one is yours.')
        : self.by === 'passport' ? t('You proved it with your passport.')
        : self.by === 'document' ? t('You passed the same document as before.')
        : self.by === 'contacts' ? t('People who know you have confirmed it.')
        : t('Your contacts see a warning and cannot pay you until they check it. Open Ledger Chat on your other device, not on a linked computer, and say that this one is yours.')
      }</p>
      {self.by ? null : <p className="ld-meta" style={{ margin: '6px 0 0' }}>{t('No longer have it? Talk to two people who know you and ask them to press “Check it is them” in your chat. So far: {n}.', { n: self.contacts })}</p>}
      </> : null}
      <PassportLink linked={mine.passport} first={!self} />
    </div>
  );
}
