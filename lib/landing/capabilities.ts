/**
 * Everything a person can do with Ledger Chat, one row each (28 December 2026). The map on the landing, the page /everything
 * and the labels come from here, so nothing the app does is missing from them and nothing is said twice.
 *
 * A row names the claim it falls under (lib/landing/claims.ts), which gives its label, and the files that show it is true.
 * test/unit/landing/capabilities.test.ts opens each one: a path that is gone, a link that leads nowhere or a text without its
 * translation fails there.
 *
 * A new function of the app gets its row here in the pull request that builds it. If it has not been tried where people will
 * use it, its claim says «In testing» and the sentence says what it lacks.
 */
import { EXTERNAL_LINKS } from '@/lib/constants/links';
import { claim, type ClaimId, type ClaimLabel } from '@/lib/landing/claims';

export type Group = 'talk' | 'call' | 'offline' | 'pay' | 'you' | 'people' | 'teams';

/** Where it works. The Android app is the chat without payments (lib/edition/play.ts). */
export type Where = 'both' | 'web' | 'android' | 'computer';

export interface Capability {
  id: string;
  group: Group;
  /** Two to five words, as a person would say it. */
  name: string;
  /** What it does, and its limit when it has one. */
  text: string;
  claim: ClaimId;
  where: Where;
  /** Where it is opened or explained. */
  href?: string;
  /** Files of the repository that show it. The first one is linked. */
  proof: readonly string[];
}

export const GROUPS: readonly { id: Group; name: string }[] = [
  { id: 'talk', name: 'Talk' },
  { id: 'call', name: 'Call' },
  { id: 'offline', name: 'Without internet' },
  { id: 'pay', name: 'Pay' },
  { id: 'you', name: 'Your account' },
  { id: 'people', name: 'With more people' },
  { id: 'teams', name: 'For teams' },
];

export const WHERE: Record<Where, string> = {
  both: 'Web and Android app',
  web: 'Web',
  android: 'Android app',
  computer: 'Computer',
};

export const CAPABILITIES: readonly Capability[] = [
  { id: 'messages', group: 'talk', name: 'Private chats and groups', text: 'Every message is encrypted on your device with MLS, the IETF standard for groups. Only the people in the chat can read it.', claim: 'messages', where: 'both', href: '/docs/ledger-chat', proof: ['lib/xmtp/client.ts'] },
  { id: 'media', group: 'talk', name: 'Voice notes, photos and video', text: 'And polls, reactions, stickers and GIFs. They travel as the words do, encrypted before they leave.', claim: 'messages', where: 'both', proof: ['lib/chat/remote-attachment.ts', 'components/chat/ExpressionPicker.tsx'] },
  { id: 'edit', group: 'talk', name: 'Reply, edit and delete for everyone', text: 'Answer one message, correct yours, or take it back from both sides. Somebody who already copied it keeps the copy.', claim: 'messages', where: 'both', proof: ['components/chat/MessageBubble.tsx'] },
  { id: 'search', group: 'talk', name: 'Search, pin and save', text: 'The search runs on your device. Our server has no messages to search.', claim: 'messages', where: 'both', proof: ['components/chat/InChatSearch.tsx', 'components/chat/SavedMessagesModal.tsx'] },
  { id: 'vanish', group: 'talk', name: 'Messages that disappear', text: 'Choose a time for each chat. In a secret chat, each message goes 15 seconds after it is sent.', claim: 'messages', where: 'both', proof: ['components/chat/BurnTimerSheet.tsx'] },
  { id: 'files', group: 'talk', name: 'Files of up to 32 GB', text: 'A film, a dataset, an archive. Each one is encrypted on your device, in pieces, before anything uploads.', claim: 'files', where: 'both', proof: ['lib/chat/large-file.ts'] },
  { id: 'articles', group: 'talk', name: 'Articles', text: 'A long text with headings, tables and formulas, written and read inside a chat.', claim: 'messages', where: 'both', proof: ['components/chat/article/ArticleEditor.tsx'] },
  { id: 'schedule', group: 'talk', name: 'Scheduled messages', text: 'Write now, send later. Your own device sends it, so Ledger Chat has to be open on it: no server can do it for you.', claim: 'messages', where: 'both', proof: ['components/chat/ScheduleMessageSheet.tsx'] },
  { id: 'notes', group: 'talk', name: 'Notes to yourself', text: 'A private notebook next to your chats, on your own devices.', claim: 'messages', where: 'both', proof: ['components/chat/PrivateNotesView.tsx'] },
  { id: 'safety', group: 'talk', name: 'Safety number', text: 'Compare a number with the other person to know that nobody is in between.', claim: 'messages', where: 'both', proof: ['components/chat/EncryptionInfoSheet.tsx'] },

  { id: 'calls', group: 'call', name: 'Voice and video calls', text: 'Device to device, encrypted in transit. When your network changes, the call moves to the new one before it leaves the old one.', claim: 'calls', where: 'both', href: '/docs/calls', proof: ['lib/calls/media.ts', 'lib/calls/resume.ts'] },
  { id: 'group-calls', group: 'call', name: 'Group calls', text: 'From any private group. Each device encrypts its voice and picture before they leave it, so the server that passes them on cannot open them.', claim: 'groupCalls', where: 'both', href: '/docs/calls', proof: ['components/chat/call/GroupCallHost.tsx', 'lib/calls/sfu/frames.worker.ts'] },
  { id: 'screen', group: 'call', name: 'Share your screen', text: 'From a computer. On iPhone and iPad it needs iOS 27, and has not been tried on a real one yet. Chrome on Android does not allow it.', claim: 'screenShare', where: 'computer', proof: ['lib/calls/group-call-session.ts'] },
  { id: 'plan', group: 'call', name: 'Schedule a call', text: 'Pick a day and an hour. It arrives as a message, with a button that puts it in your calendar.', claim: 'calls', where: 'both', proof: ['components/chat/ScheduleMeetingSheet.tsx'] },
  { id: 'ip', group: 'call', name: 'Hide your IP address', text: 'A setting sends your calls through a relay, so the other person does not learn your network address. Group calls always do.', claim: 'calls', where: 'both', proof: ['lib/calls/media.ts'] },

  { id: 'direct', group: 'offline', name: 'Direct link', text: 'Messages, voice and video between two devices on the same Wi-Fi or hotspot, with no internet and no server. Both have the page open, and opened it once before with internet. Not yet proved on real phones.', claim: 'direct', where: 'both', href: '/direct', proof: ['docs/protocol/DIRECT_SPEC.md'] },
  { id: 'nearby', group: 'offline', name: 'Messages by Bluetooth', text: 'Between people who are close, in the Android app from version 1.1.0. Words only. Not yet proved on real phones.', claim: 'nearby', where: 'android', proof: ['docs/protocol/NEARBY_SPEC.md'] },

  { id: 'payments', group: 'pay', name: 'Private payments', text: 'Send cUSDC inside the chat. The amount and who receives it stay hidden; the account that pays the network fee is public. A cap on every payment, and no external audit.', claim: 'usdc', where: 'web', href: '/docs/payments', proof: ['lib/payments/assets.ts', 'deployments/aztec-mainnet.json'] },
  { id: 'request', group: 'pay', name: 'Ask for a payment', text: 'Send the amount and the reason as a message. The other person approves it on their own device.', claim: 'usdc', where: 'web', proof: ['components/chat/PaymentRequestComposer.tsx'] },
  { id: 'wallet', group: 'pay', name: 'Private wallet', text: 'Your balance and activity are worked out on your device. We cannot see them, and we cannot recover them.', claim: 'usdc', where: 'web', href: '/dashboard', proof: ['components/zk/ZkWalletPanel.tsx'] },
  { id: 'agreements', group: 'pay', name: 'Escrow and payments over time', text: 'Written and tested on the Aztec test network. Refused with real money until an external audit.', claim: 'agreements', where: 'web', proof: ['lib/protocol/agreement-gate.ts'] },

  { id: 'passkey', group: 'you', name: 'An account without a phone number', text: 'A passkey on your device opens it, with your face or your finger. No number, no email, no address book.', claim: 'identity', where: 'both', href: '/connect', proof: ['app/api/siwe'] },
  { id: 'username', group: 'you', name: '@username and QR code', text: 'People find you by the name you choose, or by a code you show them.', claim: 'identity', where: 'both', proof: ['app/api/chat/username/lookup/route.ts'] },
  { id: 'verified', group: 'you', name: 'The verified seal', text: 'ZKPassport proves on your phone that you are one person, from your passport or ID card. We never get the document.', claim: 'personhood', where: 'both', href: '/docs/zkpassport', proof: ['app/api/personhood/verify/route.ts'] },
  { id: 'devices', group: 'you', name: 'All your devices', text: 'Link a computer or another phone with a code. You see each one, and can remove it.', claim: 'identity', where: 'both', href: '/docs/devices', proof: ['lib/link'] },
  { id: 'backup', group: 'you', name: 'Encrypted backup', text: 'A file with your history that only your password opens. If you forget the password, nobody can open it, not even us.', claim: 'identity', where: 'both', proof: ['lib/backup/archive-argon2.ts'] },
  { id: 'lock', group: 'you', name: 'Lock the app', text: 'With a PIN, or with the passkey of that device. Ledger Chat asks for it when it opens.', claim: 'identity', where: 'both', proof: ['components/chat/lock'] },

  { id: 'communities', group: 'people', name: 'Communities', text: 'Channels, roles, announcements and polls. In a private one, only its members can read the posts. In a public one, our server keeps them and anyone on Ledger Chat can read them.', claim: 'statusCommunities', where: 'both', href: '/docs/communities', proof: ['lib/communities/mls.ts', 'lib/communities/open.ts'] },
  { id: 'status', group: 'people', name: 'Status for a day', text: 'A text, a photo or a short video for your contacts. Our server keeps it that day, and it is not end-to-end encrypted.', claim: 'statusCommunities', where: 'both', proof: ['app/api/chat/stories/route.ts'] },
  { id: 'gifts', group: 'people', name: 'Numbered gifts', text: 'Something small to give in a chat. It has no price, cannot be sold and is on no blockchain.', claim: 'gifts', where: 'web', proof: ['lib/gifts/free.ts'] },
  { id: 'guess', group: 'people', name: 'Guess me', text: 'Pick five things a day and see who can guess them, in a chat or with a link that opens with no account. The picks are inside the link, covered but not encrypted. Not yet proved on real phones.', claim: 'guess', where: 'both', href: '/guess', proof: ['lib/guess/game.ts', 'docs/product/guess.md'] },
  { id: 'play', group: 'people', name: 'Overlap, a game', text: 'A small puzzle with a new round every day. It needs no account.', claim: 'gifts', where: 'web', href: '/play', proof: ['app/play/page.tsx'] },

  { id: 'agent', group: 'teams', name: 'An AI agent that asks you first', text: 'It sends you the question in a chat and waits. What you write to it is read by the AI service that runs it. The first live test is under way.', claim: 'agent', where: 'both', href: '/agent', proof: ['packages/ledgerchat-agent/README.md'] },
  { id: 'relay', group: 'teams', name: 'Your own relay', text: 'Our calls are set up by a server whose code is open. Running all of Ledger Chat on servers of your own is in design.', claim: 'relay', where: 'both', proof: ['relay/README.md'] },
  { id: 'check', group: 'teams', name: 'Everything open to check', text: 'The code, the tests, what is deployed, what each party sees and what is not finished.', claim: 'open', where: 'both', href: '/trust', proof: ['LICENSE-MIT', '.github/workflows'] },
];

export const labelFor = (c: Capability): ClaimLabel => claim(c.claim).label;
/** The file that shows a row, in the public repository. */
export const proofUrl = (path: string): string => `${EXTERNAL_LINKS.github.repo}/blob/main/${path}`;
export const inGroup = (g: Group): readonly Capability[] => CAPABILITIES.filter((c) => c.group === g);

/** The page /everything and the map of the landing. */
export const EVERYTHING = {
  title: 'Everything you can do.',
  body: 'With the state of each thing today. Nothing here is a promise: what is not proved yet says so.',
  cta: 'See each one with its proof',
  proof: 'See it in the code',
  open: 'Open',
} as const;
