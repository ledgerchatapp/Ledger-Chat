/** The id somebody has at the call server, from their account: both sides work out the other's, so no message has to carry it. */
export const derivePeerId = (address: string): string => `ledger${address.slice(2, 12).toLowerCase()}`;
