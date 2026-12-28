/**
 * Design 146 (wave 104, 27 Dec 2026): mute a community. Ficha docs/plan/fichas/146-silenciar-una-comunidad.md,
 * form (a), approved by the operator's delegation (docs/plan/DECISIONES_2026-12-27.md): communities say
 * what is new only inside the app, with a number per community worked out on this device; a muted
 * community shows none, except mentions of you while «Notify me if I'm mentioned» is on; no
 * announcements channel, so no switch for it; nothing new to our server or to a push service.
 *
 * What is proved here: the times end when they should and Always does not; the keys are synced and
 * never land in the muted-chats list; the count leaves out your own posts, control messages, channels
 * never opened here and open communities; a read that fails counts as nothing; the sheet is built from
 * ld pieces with every text in the four dictionaries; the harness and the screenshots take it.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  NOT_MUTED,
  badgeText,
  communityBadge,
  communityMuteAllKey,
  communityMuteChanges,
  communityMuteKey,
  communityUnmuteChanges,
  expiredCommunityMutes,
  isCommunityMuteKey,
  readCommunityMute,
} from '@/lib/communities/community-mute';
import { countUnread, countableChannels, unreadByCommunity, type CountablePost } from '@/lib/communities/community-unread';
import { channelKey, COMMUNITY_READ_EVENT, writeLastRead } from '@/lib/communities/reading';
import { isValidOp } from '@/lib/sync/lww';
import { DeviceStateStore, type KV } from '@/lib/sync/deviceState';
import { CommunityMuteSheet } from '@/components/communities/CommunityMuteSheet';

const read = (f: string) => fs.readFileSync(f, 'utf8');
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 27, 12, 0, 0);
const ID = 'cmk1x2y3z4a5b6c7d8e9f0g1h';
const ME = `0x${'a'.repeat(40)}`;
const OTHER = `0x${'b'.repeat(40)}`;
const SELF_INBOX = 'f'.repeat(64);
const OTHER_INBOX = 'e'.repeat(64);

function memoryKV(): KV & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
  } as KV & { data: Map<string, string> };
}

describe('146: how long a community stays muted', () => {
  it('8 hours and 1 week end at their time; Always keeps no end', () => {
    expect(communityMuteChanges(ID, '8h', true, NOW)).toEqual({ [`cmute:${ID}`]: NOW + 8 * HOUR, [`cmuteall:${ID}`]: null });
    expect(communityMuteChanges(ID, '1w', true, NOW)).toEqual({ [`cmute:${ID}`]: NOW + 7 * 24 * HOUR, [`cmuteall:${ID}`]: null });
    expect(communityMuteChanges(ID, 'always', false, NOW)).toEqual({ [`cmute:${ID}`]: true, [`cmuteall:${ID}`]: true });
    expect(communityUnmuteChanges(ID)).toEqual({ [`cmute:${ID}`]: null, [`cmuteall:${ID}`]: null });
  });

  it('an id that cannot be a key is never written', () => {
    for (const bad of ['', 'a', 'x:y', '../etc', 'a b c d e f', 'x'.repeat(65)]) {
      expect(communityMuteChanges(bad, '8h', true, NOW), bad).toBeNull();
      expect(communityUnmuteChanges(bad), bad).toBeNull();
      expect(readCommunityMute(() => true, bad, NOW)).toEqual(NOT_MUTED);
    }
  });

  it('reads as muted until the end, and not after; mentions count unless muted too', () => {
    const store: Record<string, unknown> = { ...communityMuteChanges(ID, '8h', true, NOW) };
    const get = (k: string) => store[k];
    expect(readCommunityMute(get, ID, NOW + HOUR)).toEqual({ muted: true, until: NOW + 8 * HOUR, mentions: true });
    expect(readCommunityMute(get, ID, NOW + 8 * HOUR)).toEqual(NOT_MUTED);
    expect(expiredCommunityMutes([ID], get, NOW + HOUR)).toEqual([]);
    expect(expiredCommunityMutes([ID, 'not a valid id'], get, NOW + 9 * HOUR)).toEqual([ID]);
    const always: Record<string, unknown> = { ...communityMuteChanges(ID, 'always', false, NOW) };
    expect(readCommunityMute((k) => always[k], ID, NOW + 10 * 365 * 24 * HOUR)).toEqual({ muted: true, until: null, mentions: false });
    expect(expiredCommunityMutes([ID], (k) => always[k], NOW + 10 * 365 * 24 * HOUR)).toEqual([]);
    expect(readCommunityMute(() => undefined, ID, NOW)).toEqual(NOT_MUTED);
    expect(readCommunityMute((k) => (k === communityMuteKey(ID) ? 'yes' : undefined), ID, NOW)).toEqual(NOT_MUTED);
  });

  it('the number on the row: everything, or while muted only the mentions if they still count', () => {
    const unread = { posts: 7, mentions: 2 };
    expect(communityBadge(unread, NOT_MUTED)).toEqual({ count: 7, mentionsOnly: false });
    expect(communityBadge(unread, { muted: true, until: null, mentions: true })).toEqual({ count: 2, mentionsOnly: true });
    expect(communityBadge(unread, { muted: true, until: null, mentions: false })).toEqual({ count: 0, mentionsOnly: false });
    expect(communityBadge({ posts: 3, mentions: 0 }, { muted: true, until: null, mentions: true })).toEqual({ count: 0, mentionsOnly: false });
    expect(communityBadge(undefined, NOT_MUTED)).toEqual({ count: 0, mentionsOnly: false });
    expect(communityBadge({ posts: -4, mentions: 9 }, NOT_MUTED)).toEqual({ count: 0, mentionsOnly: false });
    expect(badgeText(99)).toBe('99');
    expect(badgeText(100)).toBe('99+');
  });
});

describe('146: kept between your own devices, apart from the chats', () => {
  it('the sync accepts these keys with their values and nothing else', () => {
    const op = (k: string, v: unknown) => [k, v, 10, 'device-1'];
    expect(isValidOp(op(communityMuteKey(ID), true))).toBe(true);
    expect(isValidOp(op(communityMuteKey(ID), NOW + HOUR))).toBe(true);
    expect(isValidOp(op(communityMuteKey(ID), null))).toBe(true);
    expect(isValidOp(op(communityMuteAllKey(ID), true))).toBe(true);
    expect(isValidOp(op(communityMuteAllKey(ID), null))).toBe(true);
    expect(isValidOp(op(communityMuteKey(ID), 'always'))).toBe(false);
    expect(isValidOp(op(communityMuteKey(ID), -1))).toBe(false);
    expect(isValidOp(op(communityMuteKey(ID), false))).toBe(false);
    expect(isValidOp(op(communityMuteAllKey(ID), 5))).toBe(false);
    expect(isValidOp(op('cmute:x', true))).toBe(false);
    expect(isValidOp(op('cmute:a/b/c/d/e', true))).toBe(false);
  });

  it('a muted community is stored, read back after a restart, and never listed as a muted chat', () => {
    const kv = memoryKV();
    const store = new DeviceStateStore(ME, 'device-1', kv);
    const ops = store.set(communityMuteChanges(ID, 'always', true, NOW)!);
    // Mentions on is written as a tombstone, so it beats an older «muted too» from another device.
    expect(ops.map((o) => [o[0], o[1]])).toEqual([[communityMuteKey(ID), true], [communityMuteAllKey(ID), null]]);
    expect(store.get(communityMuteKey(ID))).toBe(true);
    expect(store.peersWhere('muted')).toEqual([]);
    expect([...kv.data.keys()].some((k) => k.startsWith('ledger_muted_'))).toBe(false);
    const again = new DeviceStateStore(ME, 'device-1', kv);
    expect(readCommunityMute((k) => again.get(k), ID, NOW)).toEqual({ muted: true, until: null, mentions: true });
    again.set(communityUnmuteChanges(ID)!);
    expect(readCommunityMute((k) => again.get(k), ID, NOW)).toEqual(NOT_MUTED);
    expect(isCommunityMuteKey(communityMuteKey(ID))).toBe(true);
    expect(isCommunityMuteKey(communityMuteAllKey(ID))).toBe(true);
    expect(isCommunityMuteKey(`muted:${OTHER}`)).toBe(false);
  });
});

describe('146: what is new, counted on this device', () => {
  const post = (sender: string, content: string, createdAt: number): CountablePost => ({ senderInboxId: sender, content, createdAt });
  const key = channelKey(ID, 'ch1');

  it('counts posts from others after your mark, and the ones that mention you', () => {
    const posts = [
      post(OTHER_INBOX, 'antes', NOW - HOUR),
      post(OTHER_INBOX, 'hola', NOW + 1),
      post(OTHER_INBOX, `mira esto @${ME}`, NOW + 2),
      post(SELF_INBOX.toUpperCase(), `yo mismo @${ME}`, NOW + 3),
      post(OTHER_INBOX, '__REACT__{"id":"x"}', NOW + 4),
      post(OTHER_INBOX, '__VOTE__{"poll":"p"}', NOW + 5),
      post(OTHER_INBOX, `correo a@${ME}`, NOW + 6),
    ];
    expect(countUnread([{ key, posts }], () => NOW, SELF_INBOX, ME)).toEqual({ posts: 3, mentions: 1 });
  });

  it('a channel never opened here counts nothing: it opens at the newest post', () => {
    expect(countUnread([{ key, posts: [post(OTHER_INBOX, 'hola', NOW)] }], () => 0, SELF_INBOX, ME)).toEqual({ posts: 0, mentions: 0 });
  });

  it('only encrypted communities, only channels with a group', () => {
    expect(countableChannels({ id: ID, communityMls: false, channels: [{ id: 'ch1', xmtpGroupId: 'g1' }] })).toEqual([]);
    expect(countableChannels({ id: ID, communityMls: true, channels: [{ id: 'ch1', xmtpGroupId: 'g1' }, { id: 'ch2', xmtpGroupId: null }, { id: 'ch3', xmtpGroupId: '' }] })).toEqual([[key, 'g1']]);
    expect(countableChannels({ id: ID, communityMls: true })).toEqual([]);
  });

  it('reads only channels you opened, and a read that fails counts as nothing', async () => {
    const asked: string[] = [];
    const readHeld = async (gid: string) => {
      asked.push(gid);
      if (gid === 'broken') throw new Error('database closed');
      return [post(OTHER_INBOX, 'hola', NOW + 1), post(OTHER_INBOX, `@${ME} ven`, NOW + 2)];
    };
    const marks: Record<string, number> = { [channelKey(ID, 'ch1')]: NOW, [channelKey('cmkother0000000000000000', 'x1')]: NOW, [channelKey('cmkbroken000000000000000', 'b1')]: NOW };
    const result = await unreadByCommunity([
      { id: ID, communityMls: true, channels: [{ id: 'ch1', xmtpGroupId: 'g1' }, { id: 'ch2', xmtpGroupId: 'g2' }] },
      { id: 'cmkopen00000000000000000', communityMls: false, channels: [{ id: 'o1', xmtpGroupId: null }] },
      { id: 'cmkother0000000000000000', communityMls: true, channels: [{ id: 'x1', xmtpGroupId: 'g3' }] },
      { id: 'cmkbroken000000000000000', communityMls: true, channels: [{ id: 'b1', xmtpGroupId: 'broken' }] },
    ], readHeld, (k) => marks[k] ?? 0, SELF_INBOX, ME);
    expect(asked).toEqual(['g1', 'g3', 'broken']);
    expect(result).toEqual({
      [ID]: { posts: 2, mentions: 1 },
      cmkother0000000000000000: { posts: 2, mentions: 1 },
      cmkbroken000000000000000: { posts: 0, mentions: 0 },
    });
  });

  it('a read that never answers is given up after its limit', async () => {
    vi.useFakeTimers();
    try {
      const pending = unreadByCommunity([{ id: ID, communityMls: true, channels: [{ id: 'ch1', xmtpGroupId: 'g1' }] }], () => new Promise<CountablePost[]>(() => undefined), () => NOW, SELF_INBOX, ME);
      await vi.advanceTimersByTimeAsync(3_000);
      expect(await pending).toEqual({ [ID]: { posts: 0, mentions: 0 } });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('146: reading a channel tells the list to count again', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('the event is said when the mark moves forward, not when it stays', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } });
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const heard: string[] = [];
    target.addEventListener(COMMUNITY_READ_EVENT, (e) => heard.push((e as CustomEvent<{ key: string }>).detail.key));
    writeLastRead('c:ch', NOW);
    writeLastRead('c:ch', NOW - 1);
    writeLastRead('c:ch', NOW + 1);
    expect(heard).toEqual(['c:ch', 'c:ch']);
  });
});

describe('146: the screen', () => {
  it('the sheet: for how long (Always first chosen), mentions on, what it does, one button', () => {
    const html = renderToStaticMarkup(React.createElement(CommunityMuteSheet, { open: true, communityName: 'Lectores de Vallecas', onMute: () => undefined, onClose: () => undefined }));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Lectores de Vallecas');
    expect(html).toContain('8 hours');
    expect(html).toContain('1 week');
    expect(html).toMatch(/aria-checked="true"[^>]*>(?:(?!<\/button>).)*Always/);
    expect(html).toMatch(/role="switch"[^>]*aria-checked="true"[^>]*aria-label="Notify me if I&#x27;m mentioned"/);
    expect(html).toContain('While it is muted, this community shows no number in your list.');
    expect(html).toContain('Nothing about it goes to our server.');
    expect(html).not.toMatch(/announcement/i);
  });

  it('built from ld pieces; no announcements switch, no push, nothing on hover or pulsing', () => {
    const sheet = code('components/communities/CommunityMuteSheet.tsx');
    for (const piece of ['LdSheet', 'LdRadioGroup', 'LdToggleRow', 'LdNote', 'LdButton']) expect(sheet).toContain(`<${piece}`);
    for (const f of ['components/communities/CommunityMuteSheet.tsx', 'lib/communities/community-mute.ts', 'lib/communities/community-unread.ts']) {
      expect(code(f), f).not.toMatch(/hover:|animate-pulse|animate-ping|#25D366|announce|fetch\(|\/api\/push/i);
    }
    expect(read('docs/design/canvas/gen/s3.py')).not.toMatch(/M\(146[^\n]*Avisar de los anuncios/);
  });

  it('the list: Mute and Unmute in the row menu, the number and «Muted» in the row, counted with held posts only', () => {
    const tab = code('components/chat/LedgerCommunitiesTab.tsx');
    expect(tab).toContain("{ label: 'Unmute', icon: <Bell size={16} strokeWidth={1.9} />, onSelect: mute.onUnmute }");
    expect(tab).toContain("{ label: 'Mute', icon: <BellOff size={16} strokeWidth={1.9} />, onSelect: mute.onMute }");
    expect(tab).toContain('readChannelPosts(client, gid, { held: true })');
    expect(tab).toContain('{muted ? t(" · Muted") : \'\'}');
    expect(tab).toContain('badge={communityBadge(unread[c.id], mutes[c.id] ?? NOT_MUTED)}');
    expect(tab).toContain('expiredCommunityMutes(list, get)');
    expect(tab).toContain('window.addEventListener(COMMUNITY_READ_EVENT, onRead)');
  });

  it('says «Community muted» only after reading the mute back from this device', () => {
    // Nothing kept (storage blocked) reads as not muted.
    expect(readCommunityMute(() => undefined, 'cm5abc123def').muted).toBe(false);
    const src = read('components/chat/LedgerCommunitiesTab.tsx');
    const fn = src.slice(src.indexOf('const muteCommunity ='), src.indexOf('const unmuteCommunity ='));
    const guard = fn.indexOf('if (!saved.muted) { toast.error(t("Could not mute on this device.")); return; }');
    expect(guard).toBeGreaterThan(fn.indexOf('setSynced(myAddress, changes)'));
    expect(fn.indexOf('toast.success(')).toBeGreaterThan(guard);
  });

  it('every visible text goes through t() and is in the four dictionaries', () => {
    const keys = new Set<string>();
    for (const f of ['components/communities/CommunityMuteSheet.tsx']) for (const m of code(f).matchAll(/\bt\((['"])((?:(?!\1).)+)\1/g)) keys.add(m[2]);
    for (const k of [' · Muted', '1 mention of you', '{count} mentions of you', 'Could not mute on this device.', 'Community muted', 'Community unmuted', '{unreadCount} unread', 'Mute', 'Unmute', '8 hours', '1 week', 'Always']) keys.add(k);
    expect(keys.size).toBeGreaterThan(14);
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const dict = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of keys) expect(dict[k], `${lang}: ${k}`).toBeTruthy();
    }
  });

  it('the harness shows the sheet and the rows, and the screenshots take them', () => {
    const hs = read('components/chat/e2e/CommunitiesHarness.tsx');
    expect(hs).toContain("view === 'mute'");
    expect(hs).toContain("view === 'mute-list'");
    const fx = read('components/chat/e2e/communityFixtures.ts');
    expect(fx).toMatch(/'mute', 'mute-list'\] as const/);
    const shots = read('scripts/ui/screenshots.mjs');
    expect(shots).toContain("['harness-community-mute', '/chat?e2e=communities&view=mute']");
    expect(shots).toContain("['harness-community-mute-list', '/chat?e2e=communities&view=mute-list']");
  });

  it('the map row ends in «Integrado»', () => {
    const row = read('docs/design/INTEGRATION_MAP.md').split('\n').find((l) => l.startsWith('| 146 |'));
    expect(row).toBeTruthy();
    expect(row!.endsWith(' | Integrado |')).toBe(true);
  });
});
