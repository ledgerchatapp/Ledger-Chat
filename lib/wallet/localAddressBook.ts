// lib/wallet/localAddressBook.ts
// Sovereign Local Address Book - 100% Client Side, Zero-Knowledge

import { syncLocal } from '@/lib/sync/syncBridge';
import { isPlaceholderName, profileNameOrNull } from '@/lib/chat/public-name';

export interface LocalContact {
  id: string;
  peerAddress: string;
  /** The name you see for them, or '' when there is none yet (never "Ledger User", never a wallet). */
  name: string;
  avatar?: string;
  createdAt: number;
  /**
   * true: the app filled the name in from their profile, so it follows them when they change it.
   * false: you wrote it, and nothing but you changes it. Missing: saved before 29 Dec 2026.
   */
  auto?: boolean;
}

const getStorageKey = (walletAddress: string) => `ledger_contacts_${walletAddress.toLowerCase()}`;

// A20 (18 Dec 2026): the chat list asks for a name per row on every render, and each call parsed the
// whole contact list. The parse is kept until the stored text changes (any writer, any tab).
let parsed: { key: string; raw: string; list: LocalContact[]; byPeer: Map<string, LocalContact> } | null = null;

function readContacts(walletAddress: string): { list: LocalContact[]; byPeer: Map<string, LocalContact> } {
  const key = getStorageKey(walletAddress);
  const raw = localStorage.getItem(key) || '';
  if (parsed && parsed.key === key && parsed.raw === raw) return parsed;
  let list: LocalContact[] = [];
  try { list = raw ? (JSON.parse(raw) as LocalContact[]) : []; } catch (e) { console.error("Failed to parse local contacts", e); list = []; }
  const byPeer = new Map<string, LocalContact>();
  // Older versions saved "Ledger User", "Chat 0x1234" or the wallet itself as a contact's name: that is no name.
  list = (Array.isArray(list) ? list : []).map((c) => (c?.name && isPlaceholderName(c.name) ? { ...c, name: '' } : c));
  for (const c of list) if (c?.peerAddress) byPeer.set(String(c.peerAddress).toLowerCase(), c);
  parsed = { key, raw, list, byPeer };
  return parsed;
}

export const getLocalContacts = (walletAddress: string): LocalContact[] => {
  if (typeof window === 'undefined') return [];
  try {
    // A copy: callers change the array they get (saveLocalContact pushes into it).
    return [...readContacts(walletAddress).list];
  } catch (e) {
    console.error("Failed to parse local contacts", e);
    return [];
  }
};

/**
 * Saves a contact. With `auto` the name comes from their profile and never replaces one that you
 * wrote; without it the name is yours. A photo already kept stays unless another one comes.
 */
export const saveLocalContact = (walletAddress: string, contact: Omit<LocalContact, 'id' | 'createdAt'>): LocalContact => {
  const contacts = getLocalContacts(walletAddress);
  const existingIndex = contacts.findIndex(c => c.peerAddress.toLowerCase() === contact.peerAddress.toLowerCase());
  
  const existing = existingIndex >= 0 ? contacts[existingIndex] : undefined;
  const given = isPlaceholderName(contact.name) ? '' : contact.name;
  // A name of yours (or one saved before we wrote down whose it was) stays; so does any name when none comes.
  const keep = !!existing?.name && (!given || (contact.auto === true && existing.auto !== true));
  const auto = keep ? existing!.auto : contact.auto;

  const newContact: LocalContact = {
    id: existing?.id ?? crypto.randomUUID(),
    peerAddress: contact.peerAddress.toLowerCase(),
    name: keep ? existing!.name : given,
    avatar: contact.avatar || existing?.avatar,
    createdAt: existing?.createdAt ?? Date.now(),
    ...(auto !== undefined && { auto }),
  };

  if (existingIndex >= 0) {
    contacts[existingIndex] = newContact;
  } else {
    contacts.push(newContact);
  }

  localStorage.setItem(getStorageKey(walletAddress), JSON.stringify(contacts));
  syncLocal(walletAddress, { [`contact:${newContact.peerAddress}`]: JSON.stringify(newContact) });
  
  // Dispatch a custom event so the UI can update instantly across components
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ledger_contacts_updated', { detail: { walletAddress, contacts } }));
  }
  
  return newContact;
};

export const resolveContactName = (walletAddress: string, peerAddress: string): string | null => {
  if (!peerAddress || typeof window === 'undefined') return null;
  try {
    const found = readContacts(walletAddress).byPeer.get(peerAddress.toLowerCase());
    return found?.name || null;
  } catch {
    return null;
  }
};

/**
 * They changed their name: the contact follows, if its name came from their profile. One you wrote
 * stays. For contacts saved before we wrote down whose name it was, `knownBefore` (the names this
 * device had seen in their profile) says it: the same text came from there.
 */
export const followProfileName = (walletAddress: string, peerAddress: string, profileName: string, knownBefore: ReadonlyArray<string | null | undefined> = []): boolean => {
  const name = profileNameOrNull(profileName);
  if (!name || typeof window === 'undefined') return false;
  const c = readContacts(walletAddress).byPeer.get(peerAddress.toLowerCase());
  if (!c || c.name === name) return false;
  const fromProfile = !c.name || c.auto === true || (c.auto === undefined && knownBefore.some((k) => !!k && k === c.name));
  if (!fromProfile) return false;
  const contacts = getLocalContacts(walletAddress).map((x) => (x.peerAddress.toLowerCase() === c.peerAddress.toLowerCase() ? { ...x, name, auto: true } : x));
  const next = contacts.find((x) => x.peerAddress.toLowerCase() === c.peerAddress.toLowerCase())!;
  localStorage.setItem(getStorageKey(walletAddress), JSON.stringify(contacts));
  syncLocal(walletAddress, { [`contact:${next.peerAddress.toLowerCase()}`]: JSON.stringify(next) });
  window.dispatchEvent(new CustomEvent('ledger_contacts_updated', { detail: { walletAddress, contacts } }));
  return true;
};

export const deleteLocalContact = (walletAddress: string, peerAddress: string): void => {
  const contacts = getLocalContacts(walletAddress);
  const filtered = contacts.filter(c => c.peerAddress.toLowerCase() !== peerAddress.toLowerCase());
  localStorage.setItem(getStorageKey(walletAddress), JSON.stringify(filtered));
  syncLocal(walletAddress, { [`contact:${peerAddress.toLowerCase()}`]: null });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ledger_contacts_updated', { detail: { walletAddress, contacts: filtered } }));
  }
};
