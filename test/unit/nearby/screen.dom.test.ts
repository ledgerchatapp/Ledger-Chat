// @vitest-environment jsdom
/** The screen of nearby messages, in each of its states, and what the chat lets go by Bluetooth. */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NearbyView, type NearbyViewProps } from '@/components/nearby/NearbyScreen';
import { TURN_ON } from '@/lib/nearby/bridge';
import { emptyContact, type Contact, type NearMessage, type Session } from '@/lib/nearby/store';
import { wordsOf } from '@/lib/nearby/mark';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }), useSearchParams: () => new URLSearchParams() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, React });
Element.prototype.scrollIntoView = () => {};

const BRUNO = `0x${'b'.repeat(40)}`;
const contact = (o: Partial<Contact> = {}): Contact => ({ ...emptyContact(BRUNO), name: 'Bruno', inbox: 'i', on: true, sessions: [{} as Session], ...o });
const ON = { on: true, why: 'ok', near: 2, carried: 0, waiting: 0 } as const;
let root: Root, box: HTMLElement;
const show = async (o: Partial<NearbyViewProps>) => {
  const p: NearbyViewProps = { app: true, state: ON, contacts: [contact()], open: null, thread: [], onOpen: vi.fn(), onBack: vi.fn(), onSend: vi.fn(async () => null), onOff: vi.fn(), ...o };
  await act(async () => root.render(React.createElement(NearbyView, p)));
  return p;
};
beforeEach(() => { box = document.body.appendChild(document.createElement('div')); root = createRoot(box); });
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });
const link = () => box.querySelector<HTMLAnchorElement>('[data-testid="nearby-turn-on"]');

describe('the screen', () => {
  it('off: says what it is, and turns on with a link that Android answers', async () => {
    await show({ state: { ...ON, on: false, why: 'off' } });
    expect(box.textContent).toContain('Messages with no internet');
    expect(link()?.getAttribute('href')).toBe(TURN_ON);
    expect(TURN_ON).toBe('intent:#Intent;action=org.ledgerchat.app.NEARBY;package=org.ledgerchat.app;end');
  });
  it('outside the app there is nothing to turn on, and it says where it is', async () => {
    await show({ app: false, state: { ...ON, on: false, why: 'off' } });
    expect(link()).toBeNull();
    expect(box.textContent).toContain('It works in the Ledger Chat app for Android');
  });
  it('on: who can be written to, and who has not turned it on; whoever was turned off is not there', async () => {
    const p = await show({ contacts: [contact(), contact({ peer: `0x${'c'.repeat(40)}`, name: '', sessions: [] }), contact({ peer: `0x${'d'.repeat(40)}`, name: 'Dora', on: false })] });
    expect(box.textContent).toContain('2 phones near you');
    expect(box.textContent).toContain('BrunoReady with no internet');
    expect(box.textContent).toContain('0xcccc…ccccWaiting for them to turn it on too');
    expect(box.textContent).not.toContain('Dora');
    await act(async () => { [...box.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent?.includes('Bruno'))!.click(); });
    expect(p.onOpen).toHaveBeenCalledWith(BRUNO);
  });
  it('what stops it is said, with the way to put it right', async () => {
    await show({ state: { ...ON, why: 'bluetooth' } });
    expect(box.textContent).toContain('Bluetooth is off. Turn it on to send and receive.');
    await show({ state: { ...ON, why: 'permission' } });
    expect([...box.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toContain(TURN_ON);
  });
});

describe('a chat', () => {
  const said: NearMessage[] = [
    { id: '1', peer: BRUNO, mine: true, text: '__BURN_60__::__REPLY__x1__SNIPPET__eh__::voy', at: 1, state: 'waiting' },
    { id: '2', peer: BRUNO, mine: true, text: 'ya', at: 2, state: 'delivered' },
    { id: '3', peer: BRUNO, mine: false, text: '<img src=x onerror=alert(1)>', at: 3, state: 'received' },
  ];
  const type = async (t: string) => {
    const area = box.querySelector('textarea')!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area, t); area.dispatchEvent(new Event('input', { bubbles: true })); });
    await act(async () => { area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
    return area;
  };
  it('shows only the words, as text, and says of each of ours whether it arrived', async () => {
    await show({ open: contact(), thread: said });
    const log = box.querySelector('[role=log]')!;
    expect(log.textContent).toMatch(/^voy.*Not delivered yet.*ya.*Delivered.*<img src=x onerror=alert\(1\)>/s);
    expect(log.querySelector('img')).toBeNull();
    expect(log.textContent).not.toContain('__');
  });
  it('sends once, empties what was written, and keeps it when it could not be sent', async () => {
    const p = await show({ open: contact() });
    expect((await type('  hola  ')).value).toBe('');
    expect(p.onSend).toHaveBeenCalledExactlyOnceWith('hola');
    await show({ open: contact(), onSend: async () => 'That is too long for Bluetooth. Send it in parts.' });
    expect((await type('largo')).value).toBe('largo');
    expect(box.querySelector('[role=alert]')?.textContent).toContain('too long');
  });
  it('with no keys yet nothing can be written; with a PIN on the chat nothing is read', async () => {
    await show({ open: contact({ sessions: [] }) });
    expect(box.querySelector('textarea')!.disabled).toBe(true);
    await show({ open: contact(), thread: said, locked: true });
    expect(box.querySelector('textarea')).toBeNull();
    expect(box.textContent).not.toContain('voy');
    expect(box.textContent).toContain('This chat has a PIN');
  });
});

describe('only words go by Bluetooth', () => {
  it('words, with what the chat puts before them', () => {
    for (const [t, w] of [['hola', 'hola'], ['__BURN_3600__::hola', 'hola'], ['__REPLY__id-1__SNIPPET__lo de_ayer___::sí', 'sí'], ['__BURN_5__::__THREAD__a_b-c__::__REPLY__c__SNIPPET____::x __y__', 'x __y__'], ['a {"b":1}', 'a {"b":1}'], ['línea\n__otra', 'línea\n__otra']]) expect(wordsOf(t)).toBe(w);
  });
  it('and nothing the chat would do something with', () => {
    for (const t of ['', ' \n', '__CALL_OFFER__::{}', ' __PIN__a', '__BURN_5__::__READ__', '__THREAD__a__::__BURN_5__::x', '__THREAD__a__::__CALL_OFFER__::x', '__REPLY__a__::__CALL_OFFER__::x__SNIPPET__b__::hola', '__REPLY__a__SNIPPET__b__::__PIN__c__::hola', '{"type":"payment"}', '\n{ "a":1}', '[{"a":1}]', '__REPLY__a__SNIPPET__b', '__HLSYNC1__x']) expect(wordsOf(t), t).toBe('');
  });
});
