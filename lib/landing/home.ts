/**
 * What the landing says (28 December 2026). One idea holds the page together: a conversation has two sides, what the people in it
 * see and what everybody else sees, and the page shows both. One switch turns every screen on it (components/landing/site/HomeLanding.tsx).
 *
 * Each chapter carries, under its text, what is seen from outside. It is there with the switch on either side and without a
 * script: the limit is said next to the thing it limits. Every sentence falls under a row of lib/landing/claims.ts, and
 * test/unit/landing/home.test.ts holds the ones that can be held against the code.
 */
import type { ClaimId } from '@/lib/landing/claims';

/**
 * The chapter of the direct link waits for its test with two phones (docs/audit/VERIFICATION_2026-12-28_ENLACE_DIRECTO.md).
 * Until then it is in the map and in /everything, with its label. Whoever does the test turns this on, and the row «direct» of
 * claims.ts to Live, in the same pull request.
 */
export const DIRECT_CHAPTER: boolean = false;

export const TWO_SIDES = {
  legend: 'See this page as',
  inside: 'The people talking',
  outside: 'Everyone else',
  mark: 'Seen from outside',
  sealed: 'Sealed',
  visible: 'Visible',
} as const;

export const HOME_HERO = {
  title: 'Speak freely. Pay privately.',
  line: 'Messages, calls, files and money in one app. Encrypted on your device, with no phone number.',
  primary: { label: 'Open Ledger Chat', href: '/chat' },
  secondary: { label: 'Everything it does', href: '/everything' },
  points: ['Free', 'Nothing to install', 'Open source'],
} as const;

/** One phone that stays, and the conversation that goes on. */
export const TALK = {
  title: 'One conversation. Everything in it.',
  steps: [
    { id: 'write', title: 'Say anything.', body: 'Words, voice notes, photos and polls, to one person or to a group. Your device encrypts them with MLS, the IETF standard, and the keys change as you talk.', outside: 'That something was sent, when, and its size. Not a word of it.', claim: 'messages' as ClaimId },
    { id: 'send', title: 'Send the whole project.', body: 'A film, a dataset, an archive: files of up to 32 GB, encrypted in pieces on your device before anything uploads.', outside: 'Sealed pieces and how big they are. Our storage never has the key.', claim: 'files' as ClaimId },
    { id: 'call', title: 'Call face to face.', body: 'Voice and video, device to device. Leave home with the call open: it moves from the Wi-Fi to the mobile network before it lets go of the first.', outside: 'Two addresses and the length of the call, when a relay is needed. It passes packets it cannot open.', claim: 'calls' as ClaimId },
    { id: 'vanish', title: 'Let it go.', body: 'Choose how long the messages of a chat last. Lock the app with a PIN. Your keys stay on your device, where nobody can reset them, not even us.', outside: 'What somebody copied or photographed in time. No app can take that back.', claim: 'messages' as ClaimId },
  ],
} as const;

export const GROUP = {
  title: 'Everyone in the call.',
  body: 'Start a call from any private group, with voice, camera and your screen. Each device seals its own voice and picture before they leave, and nobody in the group learns anybody’s address.',
  outside: 'The server that passes the call on sees addresses, timing and how much each one sends. It cannot open what it carries.',
  note: 'You share a screen from a computer. On iPhone and iPad it needs iOS 27 and has not been tried on a real one yet. Nobody outside the project has reviewed this encryption.',
  claim: 'groupCalls' as ClaimId,
} as const;

export const DIRECT = {
  title: 'No internet? You are still two people.',
  body: 'Show each other a code and talk: messages, voice and video between two devices on the same Wi-Fi or hotspot, with no internet and no server.',
  outside: 'Whoever shares your Wi-Fi sees that two devices are talking. Not what they say.',
  note: 'Both need the page open, and to have opened it once before with internet.',
  cta: { label: 'Open the direct link', href: '/direct' },
  claim: 'direct' as ClaimId,
} as const;

export const PAY = {
  title: 'Pay without being watched.',
  body: 'Send money inside the conversation. Your device proves that the payment is valid, and Aztec Network checks the proof without learning the amount or who receives it.',
  outside: 'That a valid payment happened, and the account that pays the network fee.',
  note: 'Private payments in cUSDC are in a closed beta on Aztec Network, on the web only, with a cap on every payment and no external audit. The amounts shown are examples.',
  cta: { label: 'How a private payment works', href: '/how-it-works#payment' },
  claim: 'usdc' as ClaimId,
} as const;

export const YOU = {
  title: 'No phone number. Just you.',
  body: 'A passkey opens your account, with your face or your finger. People find you by an @username or a code. To send money, or to wear the verified seal, ZKPassport proves on your phone that you are one person.',
  outside: 'Your @username, and your given name with an initial if you verify. We never get the document, its number or your photo.',
  cta: { label: 'How verification works', href: '/how-it-works#sign-up' },
  claim: 'identity' as ClaimId,
} as const;

/** For whoever decides for others. No customer is named, because none can be shown; no standard, because nobody has certified it. */
export const WORK = {
  title: 'For work that must not leak.',
  body: 'The same app, for a team whose conversations are worth something to somebody else.',
  cases: [
    { who: 'A board before a deal', what: 'The draft, the numbers and the call where it is decided, in one group.' },
    { who: 'A lawyer and a client', what: 'Large files, and a safety number to know who is at the other end.' },
    { who: 'A newsroom and its source', what: 'An account without a phone number, and messages that do not stay.' },
    { who: 'A team in the field', what: 'A phone and a computer with the same chats, on whatever network there is.' },
  ],
  limit: 'There is no external audit yet, and no certification. If the law protects what you handle, weigh that with whoever advises you before you bring it here.',
  links: [
    { label: 'One page to print', href: '/brief' },
    { label: 'Security and limits', href: '/security' },
    { label: 'Write to us', href: '/docs/contact' },
  ],
} as const;

/** The page turns to ink. The row of our server is read from lib/privacy/server-sees.ts, the list the app shows in Settings. */
export const SEES = {
  title: 'What everyone else sees.',
  body: 'We publish what we can see. Ask your messenger to do the same.',
  head: { who: 'Who', can: 'Can see', cannot: 'Cannot see' },
  server: 'Our server',
  rows: [
    { who: 'The message network', can: ['That something was sent to a conversation', 'When, and its size'], cannot: ['What it says'], evidence: 'docs/security/THREAT_MODEL.md' },
    { who: 'Whoever carries a call', can: ['Addresses', 'Timing, and how much each one sends'], cannot: ['Voices, faces or screens'], evidence: 'lib/calls/sfu/frames.worker.ts' },
    { who: 'Aztec Network, in a private payment', can: ['The account that pays the fee', 'That the proof is valid'], cannot: ['The amount', 'Who receives it'], evidence: 'contracts/aztec' },
    { who: 'Someone with your unlocked phone', can: ['What you see yourself'], cannot: ['What a timer has already deleted'], evidence: 'components/chat/BurnTimerSheet.tsx' },
  ],
  more: { label: 'The full list, with its sources', href: '/docs/data-inventory' },
} as const;

export const CHECK = {
  title: 'Do not take our word for it.',
  review: 'An internal security review. Not an external audit: that has not been done yet, and until it is, this page will say so.',
  cards: [
    { title: 'Read the code', text: 'All of it, with its tests and the run of each change, under MIT or Apache-2.0.', cta: 'Open GitHub', href: 'https://github.com/ledgerchatapp/Ledger-Chat' },
    { title: 'Look at the record', text: 'What is deployed and where, so that you can check it on the network yourself.', cta: 'Open the record', href: '/record' },
    { title: 'Read the limits', text: 'What we know can go wrong, what we cannot protect you from, and what is not finished.', cta: 'Read the security page', href: '/security' },
    { title: 'Tell us we are wrong', text: 'Found something? Tell us in private first, and it will be fixed in public.', cta: 'Report a problem', href: '/docs/bug-bounty' },
  ],
  networks: 'It runs on open networks',
} as const;

/** What the drawn screens say. Example people, never real data. */
export const SCREENS = {
  team: 'Harbour project',
  voice: 'Voice note, 0:24',
  poll: 'When do we sign?',
  pollA: 'Thursday',
  pollB: 'Friday',
  reply: 'Thursday. I have read it twice.',
  sealed: {
    message: { words: 'The words', size: 'Size and time' },
    upload: { words: 'The file and its name', size: 'How big it is' },
    call: { words: 'Voice and picture', size: 'Addresses and length' },
    vanish: { words: 'The words', size: 'When it was sent' },
    pay: { words: 'Amount and recipient', size: 'Who pays the fee' },
    group: { words: 'Voices, faces and screen', size: 'Addresses and timing' },
    you: { words: 'Your document and photo', size: 'Your @username' },
  },
  sharing: 'Jonas shares his screen',
  doc: 'Harbour plan',
  inCall: 'In the call',
} as const;

/** All prose of the page, for the tests of banned words and of translations. */
export const HOME_COPY = { TWO_SIDES, HOME_HERO, TALK, GROUP, DIRECT, PAY, YOU, WORK, SEES, CHECK, SCREENS } as const;
