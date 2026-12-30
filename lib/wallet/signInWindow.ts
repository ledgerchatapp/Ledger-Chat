/**
 * lib/wallet/signInWindow.ts: where the wallet window may ask for a sign-in, and that it can always be closed (30 December 2026).
 *
 * With One-Click Auth (phones, config/appkit.tsx) the wallet library checks by itself that whoever has a wallet connected has signed in, on
 * every page and each time the wallet comes back. Opening the private wallet starts the library, so a person who was signed in already met
 * "Ledger Chat needs to connect to your wallet" on top of it: it was enough that the wallet was on another network than on the day of the
 * sign-in, or that the session could not be read. That window could not be closed either: the X only shakes while the signature is
 * "required", Sign waits for a wallet app that nobody opened, and Cancel waits for that wallet to answer that it has disconnected, and then
 * signs the person out of Ledger Chat.
 *
 * Now it asks only on /connect. Anywhere else a wallet is connected to pay with it, which is never a sign-in: it neither opens a session nor
 * closes one. And where it does ask, X and Cancel close it at once, whatever the wallet does.
 */
const SIGN_IN_PAGE = '/connect';

/** Whether a wallet that connects now is somebody signing in. Not for a passkey account: its wallet only adds funds (lib/g8/passkeySession.ts). */
export function walletSignsInHere(passkeyAccount: string | null, pathname: string = window.location.pathname): boolean {
  return !passkeyAccount && pathname.replace(/\/+$/, '') === SIGN_IN_PAGE;
}

type Session = { address: string; chainId: number };
type Server<M> = { getSession(): Promise<Session | null>; verifyMessage(m: M): Promise<boolean>; signOut(): Promise<boolean> };
/** Our server, told of a wallet only while somebody signs in with it: elsewhere no session is read, opened or closed because of one. */
export function serverOnlyWhile<M>(signingIn: () => boolean, server: Server<M>): Server<M> {
  return {
    getSession: async () => (signingIn() ? server.getSession() : null),
    verifyMessage: async (m) => (signingIn() ? server.verifyMessage(m) : true),
    signOut: async () => (signingIn() ? server.signOut() : true),
  };
}

/** The part of the library's sign-in that changes here (SIWXConfig in @reown/appkit-controllers). */
type SignIn = { getSessions(chainId: string, address: string): Promise<unknown[]>; getRequired?(): boolean };

/** `leave`: the person closed the window without signing. */
export function signInOnlyWhereAsked<T extends SignIn>(library: T, signingIn: () => boolean, leave: () => void): T {
  return {
    ...library,
    getSessions: async (chainId: string, address: string) =>
      signingIn() ? library.getSessions(chainId, address) : [{ data: { accountAddress: address, chainId }, message: '', signature: '' }],
    // The library asks this only when somebody presses X, Cancel or outside its sign window. "Not required" is what lets it close.
    getRequired: () => { if (signingIn()) leave(); return false; },
  };
}

type Kit = { open(options?: never): Promise<unknown>; close(): Promise<unknown>; subscribeState(f: (s: { open: boolean }) => void): unknown };

/**
 * The window, closed for good once somebody leaves it. A signature that fails later (the wallet declines it, or it expires minutes after)
 * makes the library open its sign window again by itself: it is closed at once, until somebody asks for the window.
 */
export function staysClosed(kit: Kit): { open: Kit['open']; left: () => void } {
  let left = false;
  kit.subscribeState((s) => { if (left && s.open) void kit.close(); });
  return { open: (options) => { left = false; return kit.open(options); }, left: () => { left = true; } };
}

/** Lets a wallet go without waiting for it for ever: its app, or the relay in between, may not answer. */
export async function letWalletGo(disconnect: () => Promise<unknown>, forget: () => void, ms = 1_500): Promise<void> {
  await Promise.race([disconnect().catch(() => undefined), new Promise((ok) => setTimeout(ok, ms))]);
  forget();
}
