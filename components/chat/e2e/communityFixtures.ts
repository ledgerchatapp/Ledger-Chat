/**
 * Fixtures for the communities harness (components/chat/e2e/CommunitiesHarness.tsx), designs 119,
 * 130, 131 and 134, and managing a community: 120, 121, 128 and 143. Pure data and a fetch that never reaches the network, so tests can import them
 * without the XMTP SDK.
 */
import { HARNESS_ME } from './chatFixtures';
import { encodePoll } from '@/lib/communities/media-index';

export const HARNESS_COMMUNITY_VIEWS = ['create', 'create-channels', 'channels', 'request-sent', 'manage', 'members', 'member', 'reader', 'open', 'open-privacy', 'invites', 'rules', 'legacy', 'archived', 'archived-manage', 'reports', 'reports-resolved', 'reports-encrypted', 'transfer', 'mute', 'mute-list'] as const;
export type HarnessCommunityView = (typeof HARNESS_COMMUNITY_VIEWS)[number];

export function harnessCommunityView(raw: string | null): HarnessCommunityView {
  return (HARNESS_COMMUNITY_VIEWS as readonly string[]).includes(raw ?? '') ? (raw as HarnessCommunityView) : 'create';
}

export const FIXTURE_COMMUNITY_NAME = 'Lectores de Vallecas';

const fixtureAddress = (n: number) => `0x${'0'.repeat(38)}${n.toString(16).padStart(2, '0')}`;

/**
 * Members as GET /api/chat/communities/[id]/members returns them (designs 121 and 128): you own the
 * community (your row says ADMIN, as the create route writes it), one admin, one moderator and three
 * members. Invented names; no real person.
 */
export const FIXTURE_MEMBERS = [
  { walletAddress: HARNESS_ME, role: 'ADMIN', name: null, joinedAt: '2026-09-02T10:00:00.000Z' },
  { walletAddress: fixtureAddress(0xa1), role: 'ADMIN', name: 'Hugo Gil', joinedAt: '2026-10-04T18:20:00.000Z' },
  { walletAddress: fixtureAddress(0xa2), role: 'MODERATOR', name: 'Lena Novak', joinedAt: '2026-10-11T09:05:00.000Z' },
  { walletAddress: fixtureAddress(0xa3), role: 'MEMBER', name: 'Sara Ruiz', joinedAt: '2026-11-01T12:00:00.000Z' },
  { walletAddress: fixtureAddress(0xa4), role: 'MEMBER', name: 'Pablo Blanco', joinedAt: '2026-11-15T16:40:00.000Z' },
  { walletAddress: fixtureAddress(0xa5), role: 'MEMBER', name: 'Nuria Úbeda', joinedAt: '2026-12-03T20:10:00.000Z' },
];

/** One request to join, which only the owner and admins receive (design 120 shows it on Members). */
export const FIXTURE_REQUESTS = [{ walletAddress: fixtureAddress(0xb1), at: '2026-12-15T08:00:00.000Z', name: 'Óscar Méndez' }];

/** The member whose profile the harness opens (design 128): an admin, below you, the owner. */
export const FIXTURE_MEMBER_ADDRESS = fixtureAddress(0xa1);

/**
 * The community as GET /api/chat/communities/[id] returns it: you own it; its two channels carry a group
 * id, so each shows the lock. It does not set the MLS flag: only the create route may write that flag
 * (test/communities/r17-acceptance.test.ts), so Manage shows its non-MLS sentences and creates nothing.
 */
export const FIXTURE_COMMUNITY = {
  id: 'harness-community',
  name: FIXTURE_COMMUNITY_NAME,
  description: 'Un libro al mes y una charla el último jueves.',
  isPrivate: true,
  ownerAddress: HARNESS_ME,
  joinCode: 'HARNESS1',
  members: FIXTURE_MEMBERS.map(({ walletAddress, role, joinedAt }) => ({ walletAddress, role, joinedAt })),
  membersCount: FIXTURE_MEMBERS.length,
  channels: [
    { id: 'ch-general', name: 'general', position: 0, xmtpGroupId: 'a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5' },
    { id: 'ch-eventos', name: 'eventos', position: 1, xmtpGroupId: 'b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5' },
  ],
  // Slow mode on, so Manage shows its value on the Moderation row (design 120).
  permissions: { slowModeSeconds: 30 },
  _count: { members: FIXTURE_MEMBERS.length, channels: 2 },
};

/** Wave 44 (designs 124, 127, 145): three posts in #general, the second pinned with its own title. Times are
 *  relative to now, so "Today" and "Yesterday" read the same on every run. */
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
export const FIXTURE_POSTS = [
  { id: 'post-1', authorAddress: fixtureAddress(0xa1), authorName: 'Hugo Gil', title: null, content: 'El error venía del orden de las notas. Si las insertas antes de anularlas, falla la prueba.', createdAt: hoursAgo(30), pinnedAt: null },
  { id: 'post-2', authorAddress: HARNESS_ME, authorName: null, title: 'Encuentro de diciembre', content: 'Nos vemos el jueves a las 19:00. Charla corta sobre notas privadas y después, preguntas.', createdAt: hoursAgo(5), pinnedAt: hoursAgo(4) },
  { id: 'post-3', authorAddress: fixtureAddress(0xa2), authorName: 'Lena Novak', title: null, content: '¿Lo añades a la guía de errores frecuentes?', createdAt: hoursAgo(1), pinnedAt: null },
  // Wave 45 (design 140): a poll, as the composer encodes it.
  { id: 'post-4', authorAddress: fixtureAddress(0xa1), authorName: 'Hugo Gil', title: null, content: encodePoll('¿Qué día os viene mejor para enero?', ['Jueves 15', 'Martes 20', 'Sábado 24'], 'harnesspoll'), createdAt: hoursAgo(0.5), pinnedAt: null },
];

/**
 * Answers GET of the community, its members and its posts with the fixtures, and everything else (any change)
 * with an empty success that changes nothing.
 */
export const fixtureFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const read = !init?.method || init.method.toUpperCase() === 'GET';
  const body = !read ? {}
    : url.endsWith(`/api/chat/communities/${FIXTURE_COMMUNITY.id}`) ? { community: FIXTURE_COMMUNITY }
      : url.endsWith(`/api/chat/communities/${FIXTURE_COMMUNITY.id}/members`) ? { members: FIXTURE_MEMBERS, requests: FIXTURE_REQUESTS }
        : /\/api\/chat\/communities\/[^/]+\/posts(\?|$)/.test(url) ? { posts: FIXTURE_POSTS }
          : {};
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

/** An open (public, not encrypted) community, as its routes answer (lib/communities/open.ts, 22 Dec 2026). */
const OPEN_FIXTURE = { ...FIXTURE_COMMUNITY, id: 'harness-open', isPrivate: false, communityMls: false, openPosts: true, moderationStatus: 'APPROVED', permissions: null, membersComplete: true, channels: FIXTURE_COMMUNITY.channels.map(({ xmtpGroupId: _g, ...c }) => c) };
export const OPEN_FIXTURE_ID = OPEN_FIXTURE.id;
const openPosts: Record<string, unknown>[] = FIXTURE_POSTS.map(({ title: _t, ...p }) => p);
export const openFixtureFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const m = (init?.method ?? 'GET').toUpperCase();
  let body: unknown = {};
  if (/\/posts(\?|$)/.test(url)) {
    if (m === 'POST') { const post = { id: `new-${openPosts.length}`, authorAddress: HARNESS_ME, createdAt: new Date().toISOString(), pinnedAt: null, content: JSON.parse(String(init?.body)).content }; openPosts.push(post); body = { post, success: true }; }
    else if (m === 'DELETE') { const id = new URL(url, 'http://x').searchParams.get('postId'); const i = openPosts.findIndex((p) => p.id === id); if (i >= 0) openPosts.splice(i, 1); body = { ok: true }; }
    else body = { open: true, readOnly: false, more: false, posts: openPosts.filter((p) => !/^__(REACT|VOTE)/.test(String(p.content))).reverse(), controls: openPosts.filter((p) => /^__(REACT|VOTE)/.test(String(p.content))) };
  } else if (url.endsWith(`/communities/${OPEN_FIXTURE.id}`)) body = { community: OPEN_FIXTURE };
  else if (url.endsWith('/members')) body = { members: FIXTURE_MEMBERS, requests: [] };
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

/**
 * Design 135 (wave 96): the open community with its rules, a post of the owner pinned in the main
 * channel (lib/communities/rules.ts). Invented rules, as on the board.
 */
const RULES_POST = {
  id: 'harness-rules', authorAddress: HARNESS_ME, createdAt: '2026-12-02T10:00:00.000Z', pinnedAt: '2026-12-02T10:00:30.000Z',
  content: 'Community rules\n• Respeto: nada de insultos ni ataques personales.\n• Sin spam ni enlaces de inversión.\n• Las ofertas de trabajo, en su canal.\n• Lo que se habla aquí no se publica fuera sin permiso.',
};
export const rulesFixtureFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if ((init?.method ?? 'GET').toUpperCase() === 'GET' && /\/posts\?pinned=1$/.test(url)) {
    return new Response(JSON.stringify({ posts: [RULES_POST] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return openFixtureFetch(input, init);
};

/**
 * Design 138 (wave 98): a community made before 24 November 2026, read-only (lib/communities/legacy.ts),
 * that you own and have not re-created yet, so «Re-create it end-to-end encrypted» shows.
 */
const LEGACY_FIXTURE = { ...OPEN_FIXTURE, id: 'harness-legacy', openPosts: false, postsReadOnly: true, successorId: null };
export const LEGACY_FIXTURE_ID = LEGACY_FIXTURE.id;
export const legacyFixtureFetch: typeof fetch = async (input) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  let body: unknown = {};
  if (/\/posts(\?|$)/.test(url)) body = { readOnly: true, more: false, posts: openPosts.filter((p) => !/^__(REACT|VOTE)/.test(String(p.content))).reverse() };
  else if (url.endsWith(`/communities/${LEGACY_FIXTURE.id}`)) body = { community: LEGACY_FIXTURE };
  else if (url.endsWith('/members')) body = { members: FIXTURE_MEMBERS, requests: [] };
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

/**
 * Design 144 (wave 101): the open community with #eventos archived on 1 December, read by its owner
 * in that channel (view=archived) and in Manage › Channels (view=archived-manage).
 */
const ARCHIVED_FIXTURE = { ...OPEN_FIXTURE, channels: OPEN_FIXTURE.channels.map((c) => (c.id === 'ch-eventos' ? { ...c, archivedAt: '2026-12-01T10:00:00.000Z' } : c)) };
export const ARCHIVED_CHANNEL_ID = 'ch-eventos';
export const archivedFixtureFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if ((init?.method ?? 'GET').toUpperCase() === 'GET' && url.endsWith(`/communities/${OPEN_FIXTURE.id}`)) {
    return new Response(JSON.stringify({ community: ARCHIVED_FIXTURE }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return openFixtureFetch(input, init);
};

/**
 * Design 142: two invitations collected from chats (lib/communities/received-invites.ts), newest first.
 * Invented people and codes; the names are put in the profile cache by the harness.
 */
export const FIXTURE_RECEIVED_INVITES = [
  { code: 'LVK7Q2', from: fixtureAddress(0xb1), at: Date.parse('2026-12-22T18:30:00.000Z'), name: 'Clara Fuentes' },
  { code: 'DPX9M4', from: fixtureAddress(0xb2), at: Date.parse('2026-12-20T09:15:00.000Z'), name: 'Marta López' },
] as const;

/**
 * Design 146 (wave 104): three rows of the list of communities. One with posts you have not read on
 * this device, one muted that still counts a mention of you, one muted with nothing to show. Invented
 * names and ids; the numbers are fixed here, not counted.
 */
export const FIXTURE_MUTE_ROWS = [
  {
    c: { id: 'fixture-mute-a', name: FIXTURE_COMMUNITY_NAME, description: 'Un libro al mes, en el barrio.', membersCount: 24, isPrivate: true, createdAt: 0, joinCode: '' },
    mute: { muted: false, until: null, mentions: true },
    badge: { count: 3, mentionsOnly: false },
  },
  {
    c: { id: 'fixture-mute-b', name: 'Huerto de la Arganzuela', description: 'Turnos de riego y semillas.', membersCount: 9, isPrivate: true, createdAt: 0, joinCode: '' },
    mute: { muted: true, until: null, mentions: true },
    badge: { count: 1, mentionsOnly: true },
  },
  {
    c: { id: 'fixture-mute-c', name: 'Ciclistas del Manzanares', description: 'Rutas de los domingos.', membersCount: 41, isPrivate: false, createdAt: 0, joinCode: '' },
    mute: { muted: true, until: null, mentions: false },
    badge: { count: 0, mentionsOnly: false },
  },
] as const;

/**
 * Designs 123 and 141 (wave 107): the reports of the open community, as GET …/reports answers them for its owner.
 * Two open (a post reported by 4 people, a member by 1, so no number) and three resolved. Invented names,
 * no real person; who reported is never in the answer, so it is not here either.
 */
const REPORTED_POST_AUTHOR = fixtureAddress(0xc1);
const REPORTED_MEMBER = fixtureAddress(0xc2);
export const FIXTURE_REPORTS_OPEN = [
  { key: `post:${OPEN_FIXTURE.id}:post-spam`, kind: 'post', postId: 'post-spam', reportedAddress: REPORTED_POST_AUTHOR, name: 'Promo Global', reason: 'spam', people: 4, last: hoursAgo(0.4), attached: null, resolution: null, resolvedAt: null, post: { content: 'Gana un 30 % diario con nuestro bot de inversión. Escríbeme por privado.' }, stillMember: true, canRemove: true },
  { key: `member:${OPEN_FIXTURE.id}:${REPORTED_MEMBER}`, kind: 'member', postId: null, reportedAddress: REPORTED_MEMBER, name: 'Dani Vega', reason: 'harassment', people: null, last: hoursAgo(26), attached: null, resolution: null, resolvedAt: null, stillMember: true, canRemove: true },
];
export const FIXTURE_REPORTS_RESOLVED = [
  { key: `post:${OPEN_FIXTURE.id}:post-old`, kind: 'post', postId: 'post-old', reportedAddress: REPORTED_POST_AUTHOR, name: 'Promo Global', reason: 'spam', people: 3, last: hoursAgo(5), attached: null, resolution: 'deleted', resolvedAt: hoursAgo(3), post: null, stillMember: true, canRemove: true },
  { key: `member:${OPEN_FIXTURE.id}:${fixtureAddress(0xc3)}`, kind: 'member', postId: null, reportedAddress: fixtureAddress(0xc3), name: 'Rubén Sanz', reason: 'harassment', people: null, last: hoursAgo(30), attached: null, resolution: 'removed', resolvedAt: hoursAgo(28), stillMember: false, canRemove: false },
  { key: `member:${OPEN_FIXTURE.id}:${fixtureAddress(0xc4)}`, kind: 'member', postId: null, reportedAddress: fixtureAddress(0xc4), name: 'Jorge Pastor', reason: 'spam', people: 2, last: '2026-12-10T09:00:00.000Z', attached: null, resolution: 'kept', resolvedAt: '2026-12-10T11:30:00.000Z', stillMember: true, canRemove: true },
];
/** The same in an encrypted community: the server has no post, only the text a reporter chose to attach, or none. */
export const FIXTURE_REPORTS_ENCRYPTED = [
  { ...FIXTURE_REPORTS_OPEN[0], key: `post:${FIXTURE_COMMUNITY.id}:post-spam`, post: undefined, canRemove: false, attached: 'Gana un 30 % diario con nuestro bot de inversión. Escríbeme por privado.' },
  { ...FIXTURE_REPORTS_OPEN[0], key: `post:${FIXTURE_COMMUNITY.id}:post-2`, postId: 'post-2', reason: 'harassment', people: null, post: undefined, canRemove: false, attached: null, name: 'Dani Vega', reportedAddress: REPORTED_MEMBER },
];
const reportsAnswer = (url: string, encrypted: boolean) => {
  const resolved = /[?&]status=resolved/.test(url);
  return { items: resolved ? (encrypted ? [] : FIXTURE_REPORTS_RESOLVED) : encrypted ? FIXTURE_REPORTS_ENCRYPTED : FIXTURE_REPORTS_OPEN, more: false, open: !encrypted, encrypted, locked: false };
};
/** GET …/reports from the fixtures; POST answers that it was kept, and changes nothing. */
export const reportsFixtureFetch = (encrypted: boolean): typeof fetch => async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (/\/reports(\?|$)/.test(url)) {
    const body = (init?.method ?? 'GET').toUpperCase() === 'POST' ? { ok: true, resolution: 'kept', resolved: 0, removed: null } : reportsAnswer(url, encrypted);
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return openFixtureFetch(input, init);
};
