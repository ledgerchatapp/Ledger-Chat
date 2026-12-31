/**
 * What the server answers, in words a person can use (25 Dec 2026).
 *
 * The server answers in English, and some of its sentences are for whoever writes the app ("Forbidden: …", "Internal server
 * error"). The screens showed them as they came, over a sentence of their own that was already translated. Here is what may be shown:
 * the ones that tell the person something, in their language, and for any other the screen's own sentence.
 */
import type { Translate } from './runtime';

/** What the server says → what is read. test/unit/i18n/server-words.test.ts checks that the server still says each, and its four translations. */
export const SAID: Record<string, string> = {
  // Contact requests
  'Too many contact requests. Try again later.': 'Too many contact requests. Try again later.',
  'Request was declined. You can try again after 24 hours.': 'They declined your request. You can send another one after 24 hours.',
  // Joining a community, or leaving it
  'Too many attempts to join. Wait a minute and try again.': 'Too many attempts to join. Wait a minute and try again.',
  'This invite link has expired or was revoked by the administrator.': 'This invite has expired or was withdrawn. Ask for a new one.',
  'This community has too many pending requests. Try again later.': 'This community has too many requests waiting. Try again later.',
  'Only admins can change this.': 'Only admins can change this.',
  'Only the owner can delete this community': 'Only the owner can delete this community',
  'The owner cannot be removed. Delete the community instead.': 'The owner cannot be removed. Delete the community instead.',
  // Transferring the ownership of a community (design 139, wave 108)
  'Only the owner can transfer this community.': 'Only the owner can transfer this community.',
  'You already own this community.': 'You already own this community.',
  'Only an admin of this community can become its owner.': 'Only an admin of this community can become its owner.',
  'In a public community, the new owner needs a verified account.': 'In a public community, the new owner needs a verified account.',
  'They already own this community.': 'They already own this community.',
  'Someone changed the owner first. Nothing was changed.': 'Someone changed the owner first. Nothing was changed.',
  'This person cannot be made the owner.': 'This person cannot be made the owner.',
  'This community is read-only. Its ownership cannot be transferred.': 'This community is read-only. Its ownership cannot be transferred.',
  // Communities: what the person may do, and why not
  'Already a member': 'Already a member',
  'Channel not found': 'Channel not found',
  'Communities are unavailable right now. Nothing was created; try again in a minute.': 'Communities are unavailable right now. Nothing was created; try again in a minute.',
  'Community not found': 'Community not found',
  'Could not change the pin. Try again.': 'Could not change the pin. Try again.',
  'Could not create the community. Try again.': 'Could not create the community. Try again.',
  'Encrypted messaging is not ready on this device yet, so the community was not created. Wait a moment and try again.': 'Encrypted messaging is not ready on this device yet, so the community was not created. Wait a moment and try again.',
  'Name required': 'Name required',
  'Not saved. Try again in a moment.': 'Not saved. Try again in a moment.',
  'Only admins and moderators can pin in this community': 'Only admins and moderators can pin in this community',
  'Only admins can change these settings.': 'Only admins can change these settings.',
  'Only an owner or admin can re-create this community.': 'Only an owner or admin can re-create this community.',
  'Only its author, an admin or a moderator can delete this post.': 'Only its author, an admin or a moderator can delete this post.',
  'Only members can post here.': 'Only members can post here.',
  'Only the owner, admins and moderators can post in this community.': 'Only the owner, admins and moderators can post in this community.',
  'Only the owner and admins answer join requests.': 'Only the owner and admins answer join requests.',
  'Only the owner and admins can add members.': 'Only the owner and admins can add members.',
  'Only the owner and admins can change roles.': 'Only the owner and admins can change roles.',
  'Photos, files and voice messages are turned off for members in this community.': 'Photos, files and voice messages are turned off for members in this community.',
  'Polls are turned off for members in this community.': 'Polls are turned off for members in this community.',
  'Links are turned off for members in this community. Remove the link to send.': 'Links are turned off for members in this community. Remove the link to send.',
  'Slow mode is on. You can post again in {seconds} s.': 'Slow mode is on. You can post again in {seconds} s.',
  'Post not found': 'Post not found',
  'The main channel cannot be deleted. It carries the community\'s posts.': 'The main channel cannot be deleted. It carries the community\'s posts.',
  // Design 144: archived channels
  'The main channel cannot be archived. It carries the community\'s posts.': 'The main channel cannot be archived. It carries the community\'s posts.',
  'This channel is archived. You can read it, but not write.': 'This channel is archived. You can read it, but not write.',
  'Too many changes. Wait a moment.': 'Too many changes. Wait a moment.',
  'The new community no longer exists.': 'The new community no longer exists.',
  'The owner is already a member': 'The owner is already a member',
  'The owner role cannot be changed': 'The owner role cannot be changed',
  'They need to have you as a contact, or ask to join with the invite link.': 'They need to have you as a contact, or ask to join with the invite link.',
  'This community does not accept posts with more than 3 links.': 'This community does not accept posts with more than 3 links.',
  'This community has not been re-created.': 'This community has not been re-created.',
  'This community is already end-to-end encrypted.': 'This community is already end-to-end encrypted.',
  'This community was already re-created.': 'This community was already re-created.',
  'This kind of message cannot be posted in a community.': 'This kind of message cannot be posted in a community.',
  'This person cannot be added.': 'This person cannot be added.',
  'You are sending messages too fast. Wait a moment.': 'You are sending messages too fast. Wait a moment.',
  'You can only change the role of someone below you, to a role below your own.': 'You can only change the role of someone below you, to a role below your own.',
  'You can only give a role below your own.': 'You can only give a role below your own.',
  'You can only remove someone below you.': 'You can only remove someone below you.',
  'The post is too long': 'This post is too long. Make it shorter and try again.',
  'The message is too long.': 'This post is too long. Make it shorter and try again.',
  'This community is currently locked for members': 'Only the owner, admins and moderators can post in this community.',
  'Open communities are turned off on this server.': 'Open communities cannot be created right now.',
  'This channel was already restored.': 'This channel changed on another device. Reload the community.',
  // Your account, or theirs
  'Your access to this part of Ledger Chat is suspended.': 'Your access to this part of Ledger Chat is suspended.',
  'Ledger Chat could not check this account right now. Try again in a minute.': 'Ledger Chat could not check this right now. Try again in a minute.',
  'Ledger Chat could not check this person right now. Try again in a minute.': 'Ledger Chat could not check this right now. Try again in a minute.',
  'Cannot send request to yourself': 'This is your own account.',
  // An invitation to write to somebody
  'This invite has expired': 'This invite has expired or was withdrawn. Ask for a new one.',
  'This invite was already used': 'Someone already used this invite, and it works only once. Ask for a new one.',
  'This is your own invite': 'This is your own invite.',
  'Invalid invite': 'This invite is not valid. Ask for a new one.',
  // A computer and the phone that signs for it
  'Link new devices from your phone.': 'Link new devices from your phone.',
  'Unlink other devices from your phone.': 'Unlink other devices from your phone.',
  'This code has expired. Refresh it on the computer.': 'This code has expired. Show a new one on the computer and scan it.',
  'This version of Ledger Chat on your phone is out of date. Reload it and scan again.': 'This version of Ledger Chat is out of date. Reload it and scan again.',
  'Your phone already has requests waiting. Answer them first.': 'Your phone already has requests waiting. Answer them first.',
  'Too many signing requests. Wait a few minutes.': 'Too many requests. Wait a few minutes and try again.',
  'This request has expired.': 'That request ran out of time. Try again on your computer.',
  // Signing in
  'Too many sign-in attempts. Please wait and try again.': 'Too many attempts from this network. Wait a few minutes and try again.',
  'Complete the human presence check first.': 'First, follow the light with your finger. Then try again.',
  'Message issued in future — check your device clock.': 'The clock of this device is wrong. Set its date and time to automatic and try again.',
  'Signature not yet valid.': 'The clock of this device is wrong. Set its date and time to automatic and try again.',
  'Signature challenge expired — request a new sign-in.': 'It took too long, or the clock of this device is wrong. Try again.',
  'Signature challenge expired.': 'It took too long, or the clock of this device is wrong. Try again.',
  'Nonce expired or already used.': 'It took too long. Try again.',
  'No nonce in session. Request a new nonce.': 'It took too long. Try again.',
  // A community's reports (designs 123 and 141, app/api/chat/communities/[id]/reports)
  'Only the owner, admins and moderators see the reports of this community.': 'Only the owner, admins and moderators see the reports of this community.',
  'Ledger Chat reviews this report.': 'Ledger Chat reviews this report. The community cannot resolve it.',
  'Only a post of an open community can be deleted here. In an encrypted community our server cannot read or delete posts.': 'Only a post of an open community can be deleted here. In an encrypted community our server cannot read or delete posts.',
  'They are no longer a member of this community. Choose Keep to close the report.': 'They are no longer a member of this community. Choose Keep to close the report.',
  'It is not known who wrote this post.': 'It is not known who wrote this post.',
  'In an encrypted community, read the post in its channel and remove its author from Members.': 'In an encrypted community, read the post in its channel and remove its author from Members.',
  'The reports could not be loaded. Try again.': 'The reports could not be loaded. Try again.',
  'Nothing was changed. Try again.': 'Nothing was changed. Try again.',
};

/** The ones with a number inside. */
const LIKE: Array<[RegExp, string]> = [
  [/^You created \d+ public communities today\./, 'You have created too many public communities today. Make this one private, or try again tomorrow.'],
  [/^You created \d+ communities today\./, 'You have created too many communities today. Try again tomorrow.'],
  [/^A status is 1 to \d+ characters/, 'This status is too long. Make it shorter and try again.'],
  [/^A community has at most \d+ channels\./, 'This community already has all the channels it can have.'],
];

/** Said only by a server that is not ledgerchat.org (lib/selfhost/access.ts), and only its pages carry them (lib/site/self-host.ts). */
export const SAID_THERE: Record<string, string> = {
  'This server is by invitation. Ask whoever runs it for a link and open it on this device.': 'This server is by invitation. Ask whoever runs it for a link and open it on this device.',
  'This invitation has ended. Ask for a new one.': 'This invitation has ended. Ask for a new one.',
  'This invitation was already used. Ask for a new one.': 'This invitation was already used. Ask for a new one.',
  'Whoever runs this server has closed this account.': 'Whoever runs this server has closed this account.',
  'This server cannot check invitations right now. Try again in a minute.': 'This server cannot check invitations right now. Try again in a minute.',
};

/** In English, for a screen that translates later what it keeps. Null when it is not a sentence to show. */
export function knownWords(said: unknown): string | null {
  if (typeof said !== 'string') return null;
  if (Object.hasOwn(SAID, said)) return SAID[said];
  if (process.env.NEXT_PUBLIC_SELF_HOST && Object.hasOwn(SAID_THERE, said)) return SAID_THERE[said];
  return LIKE.find(([shape]) => shape.test(said))?.[1] ?? null;
}

/** The server's sentence in the reader's words, or the screen's own (already translated) when it is not one to show. */
export function serverWords(said: unknown, otherwise: string, t: Translate, params?: Record<string, string | number>): string {
  const words = knownWords(said);
  return words ? t(words, params) : otherwise;
}
