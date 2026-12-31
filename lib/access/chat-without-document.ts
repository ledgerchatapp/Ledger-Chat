/**
 * lib/access/chat-without-document.ts: chat first, document later. Off by default.
 *
 * Today an account verifies with ZKPassport before it can use anything (operator decision of 28 November
 * 2026), with a temporary exception until 31 December (lib/access/ethereum-wallet.ts). With this switch a
 * person opens an account with a passkey and chats, and verifies only for new money: joining a payments beta
 * and sending cUSDC. Getting money out is never held back by it (the wallet stays in "exits").
 *
 * The document was also what stopped one person from opening a thousand accounts. So the switch does nothing
 * unless the human presence check is in the same build (NEXT_PUBLIC_HUMAN_GATE), and the server then asks
 * for that check at every sign-in (lib/g8/humanGate.ts). It is a weaker barrier than a document.
 *
 * What does not change: the verified seal, the beta's list and caps, the country rules and the exits-only
 * mode. Texts that must change before it is switched on: docs/design/CHAT_WITHOUT_DOCUMENT.md.
 *
 * On a server that is not ledgerchat.org (lib/site/self-host.ts) it is always so: who comes in is decided there with invitations, and
 * in an open one with the human presence check.
 *
 * Shared by the middleware (edge), the routes and the browser, so it imports nothing.
 */
export function chatWithoutDocument(
  v: string | undefined = process.env.NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT,
  gate: string | undefined = process.env.NEXT_PUBLIC_HUMAN_GATE,
  selfHosted: string | undefined = process.env.NEXT_PUBLIC_SELF_HOST,
): boolean {
  if (selfHosted) return true;
  return v === 'on' && (gate === '1' || gate === 'true');
}

/** Where new money starts. These ask for the document even while the chat does not. */
const MONEY = ['/beta', '/alpha', '/api/beta', '/api/alpha', '/api/oxide'];

/** Whether this path still needs the document. Always true while the switch is off. */
export function documentNeededFor(pathname: string, open: boolean = chatWithoutDocument()): boolean {
  if (!open) return true;
  return MONEY.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

/** An account without the document never sends cUSDC. What it already holds stays visible and can leave. */
export function visibilityWithoutDocument<V extends string>(v: V): V | 'exits' {
  return v === 'send' ? 'exits' : v;
}
