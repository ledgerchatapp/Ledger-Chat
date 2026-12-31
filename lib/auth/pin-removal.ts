/**
 * lib/auth/pin-removal.ts: what a person signs to take a forgotten PIN away from their account.
 *
 * Shared by the browser (lib/auth/pin-client.ts) and the server (lib/auth/pin-proof.ts). A sentence of its own, and not the one
 * of signing in: the server takes no other here, so a signature made to enter never removes a PIN.
 */
export const PIN_REMOVAL_STATEMENT = 'Remove the PIN of my Ledger Chat account.';
