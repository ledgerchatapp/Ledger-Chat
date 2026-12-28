/**
 * lib/dashboard/account.ts — what our server already keeps about the signed-in account, read for the
 * dashboard (28 Dec 2026, fifth version; the operator chose it on that day: "Sí, solo lo que ya tiene").
 *
 * The one file of the dashboard that talks to our server, and only like this:
 *   - GET only, with the session cookie, no body and no header of its own;
 *   - only the four answers in ACCOUNT_READS, the same ones the chat, Settings and /beta already ask;
 *   - the only value it puts in a URL is the account's own address, which the session already names.
 * Nothing the browser computed (balances, payments, contacts, notes, messaging counts) is ever sent:
 * test/unit/dashboard/privacy.test.ts and test/unit/dashboard/account.test.ts hold it to that.
 *
 * Every answer goes through a parser that keeps only the fields the page shows, so a field the server
 * adds tomorrow never reaches the screen by accident.
 */
import type { PersonhoodStatus } from '@/lib/personhood/config';
import { membershipView, type GateStatus } from '@/lib/beta/gate';
import { ETHEREUM_ACCESS_UNTIL, ethereumAccessDaysLeft, ethereumAccessOpen } from '@/lib/access/ethereum-wallet';

export type AccountRead = 'identity' | 'beta' | 'profile' | 'service';

/** The only server paths the dashboard reads. */
export const ACCOUNT_READS: Record<AccountRead, string> = {
  identity: '/api/personhood/status',
  beta: '/api/beta/cusdc/status',
  profile: '/api/user/profile?walletAddress=',
  service: '/api/status/summary?lite=1',
};

/** How often each one is read again while the tab is visible and online. */
export const ACCOUNT_EVERY_MS: Record<AccountRead, number> = {
  identity: 5 * 60_000,
  beta: 5 * 60_000,
  profile: 5 * 60_000,
  service: 30_000,
};

export function accountUrl(read: AccountRead, account: string): string {
  if (read !== 'profile') return ACCOUNT_READS[read];
  return ACCOUNT_READS.profile + encodeURIComponent(account.toLowerCase());
}

/* ---------------------------------------------------------------- shapes */

export interface IdentityFacts {
  /** Whether Ledger Chat asks this deployment's accounts for ZKPassport. */
  required: boolean;
  verified: boolean;
  /** ZKPassport (the gold tick) or a document chip we checked ourselves (no face, no tick). */
  method: 'zkpassport' | 'chip' | null;
  since: number | null;
  /** The verified name shown beside the gold tick. */
  name: string | null;
  needsName: boolean;
}

export interface ProfileFacts {
  displayName: string | null;
  /** The @username, without the @. */
  username: string | null;
  language: string | null;
}

export type ServiceOverall = 'operational' | 'limited' | 'degraded' | 'outage';

export interface ServiceFacts {
  overall: ServiceOverall;
  maintenance: boolean;
  commit: string | null;
  checkedAt: number | null;
}

/* --------------------------------------------------------------- parsers */

const str = (v: unknown, max = 80): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const time = (v: unknown): number | null => {
  if (typeof v !== 'string') return null;
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : null;
};

export function parseIdentity(raw: unknown): IdentityFacts {
  const r = (raw ?? {}) as Partial<PersonhoodStatus>;
  if (typeof r.verified !== 'boolean') throw new Error('The verification status could not be read.');
  return {
    required: r.required === true,
    verified: r.verified,
    method: r.method === 'zkpassport' || r.method === 'chip' ? r.method : null,
    since: time(r.since),
    name: str(r.name, 60),
    needsName: r.needsName === true,
  };
}

/** The beta answer, cut to what lib/beta/gate.ts reads (betaSummary, membershipView). */
export function parseBeta(raw: unknown): GateStatus {
  const r = (raw ?? {}) as Partial<GateStatus>;
  if (typeof r.member !== 'boolean' || typeof r.open !== 'boolean') throw new Error('The beta status could not be read.');
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 6) : []);
  return {
    open: r.open,
    reasons: list(r.reasons),
    member: r.member,
    active: r.active === true,
    access: r.access === true,
    accessReasons: list(r.accessReasons),
    visibility: r.visibility === 'send' || r.visibility === 'exits' ? r.visibility : 'hidden',
    capacity: typeof r.capacity === 'number' && r.capacity > 0 ? r.capacity : 0,
    remaining: typeof r.remaining === 'number' ? r.remaining : null,
    // The notice text is long and shown on /beta; the dashboard needs only that there is one.
    notice: { version: str(r.notice?.version, 40) ?? '', text: [] },
    request: r.request === 'pending' || r.request === 'approved' || r.request === 'declined' ? r.request : 'none',
    reserved: r.reserved === true,
    since: str(r.since, 40),
  };
}

/** GET /api/user/profile answers { success, data } to the owner; a 404 means no profile was saved yet. */
export function parseProfile(raw: unknown): ProfileFacts {
  const d = ((raw as { data?: unknown } | null)?.data ?? {}) as Record<string, unknown>;
  const username = str(d.chatName, 40);
  return {
    displayName: str(d.displayName, 60),
    username: username ? username.replace(/^@+/, '') : null,
    language: str(d.language, 12),
  };
}

export function parseService(raw: unknown): ServiceFacts {
  const r = (raw ?? {}) as { overall?: unknown; maintenance?: { on?: unknown }; build?: { commit?: unknown }; checkedAt?: unknown };
  const overall = r.overall;
  if (overall !== 'operational' && overall !== 'limited' && overall !== 'degraded' && overall !== 'outage') throw new Error('The service status could not be read.');
  return { overall, maintenance: r.maintenance?.on === true, commit: str(r.build?.commit, 12), checkedAt: time(r.checkedAt) };
}

/* ---------------------------------------------------------------- reader */

export type ServerGet = (url: string) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

/** The real reader: a plain GET with the session cookie, never cached, nothing sent but the URL. */
export const serverGet: ServerGet = (url) => fetch(url, { method: 'GET', credentials: 'include', cache: 'no-store' });

const EMPTY_PROFILE: ProfileFacts = { displayName: null, username: null, language: null };

export async function readAccount<K extends AccountRead>(read: K, account: string, get: ServerGet = serverGet): Promise<AccountValue[K]> {
  if (!/^0x[0-9a-fA-F]{40}$/.test(account)) throw new Error('No Ledger Chat account is signed in.');
  const res = await get(accountUrl(read, account));
  if (read === 'profile' && res.status === 404) return EMPTY_PROFILE as AccountValue[K];
  if (res.status === 401) throw new Error('The session ended. Sign in again.');
  if (!res.ok) throw new Error('Our server did not answer.');
  const body = await res.json();
  const parse = { identity: parseIdentity, beta: parseBeta, profile: parseProfile, service: parseService }[read];
  return parse(body) as AccountValue[K];
}

export interface AccountValue {
  identity: IdentityFacts;
  beta: GateStatus;
  profile: ProfileFacts;
  service: ServiceFacts;
}

/* --------------------------------------------------------------- derived */

/** The name the page greets the account with: the verified one first, then the one it chose. */
export function accountName(identity?: IdentityFacts | null, profile?: ProfileFacts | null): string | null {
  return identity?.name ?? profile?.displayName ?? (profile?.username ? `@${profile.username}` : null);
}

export interface AccountAlert {
  id: string;
  level: 'action' | 'warn' | 'info';
  text: string;
  vars?: Record<string, string | number>;
  href?: string;
  link?: string;
}

/**
 * What the account itself needs, from the server's answers. Only facts the server stated:
 * nothing here is guessed when an answer is missing.
 */
export function accountAlerts(a: { identity?: IdentityFacts | null; beta?: GateStatus | null; service?: ServiceFacts | null; now: number; until?: string }): AccountAlert[] {
  const out: AccountAlert[] = [];
  const { identity, beta, service } = a;
  // The access ends at 23:59:59 UTC: the date is said in UTC, so no time zone moves it to the next day.
  if (service?.maintenance) out.push({ id: 'maintenance', level: 'warn', text: 'Ledger Chat is in maintenance. The chat may not open until it ends.', href: '/status', link: 'Status' });
  else if (service && service.overall !== 'operational') out.push({ id: 'service', level: 'warn', text: 'Part of Ledger Chat is not working normally right now.', href: '/status', link: 'Status' });
  if (identity && identity.required && !identity.verified) {
    const until = a.until ?? ETHEREUM_ACCESS_UNTIL;
    if (ethereumAccessOpen(a.now, until)) {
      out.push({ id: 'verify', level: 'action', text: 'This account is not verified. It can use Ledger Chat without ZKPassport until {date} ({n} days left); after that it needs ZKPassport. Your money stays in your Aztec account either way.', vars: { date: new Date(until).toLocaleDateString(undefined, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }), n: ethereumAccessDaysLeft(a.now, until) }, href: '/connect?verify=1&redirect=%2Fdashboard', link: 'Verify with ZKPassport' });
    } else {
      out.push({ id: 'verify', level: 'action', text: 'This account is not verified. Ledger Chat asks every account for one ZKPassport proof.', href: '/connect?verify=1&redirect=%2Fdashboard', link: 'Verify with ZKPassport' });
    }
  }
  if (identity?.verified && identity.method === 'zkpassport' && identity.needsName) out.push({ id: 'name', level: 'info', text: 'Your verified name is missing: one more scan adds it beside the gold tick.', href: '/connect?verify=1&name=1', link: 'Add it' });
  // The beta notice changed and the member has not confirmed it: the one beta state that needs them.
  if (membershipView(beta ?? null, true)?.state === 'action') out.push({ id: 'beta', level: 'action', text: 'The beta notice changed. Confirm it to keep using cUSDC.', href: '/beta', link: 'Open the beta' });
  return out;
}
