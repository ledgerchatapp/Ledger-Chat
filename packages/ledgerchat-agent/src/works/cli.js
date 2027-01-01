// `works-key` and `works-try`: the two things about works that are done by hand on this computer.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { readSettings, writeSettings } from '../settings.js';
import { Api, ApiError, looksLikeKey } from './api.js';
import { checkOrder } from './order.js';
import { agentSpec, environmentSpec, outcome, progress } from './prompt.js';
import { DEFAULT_MODEL } from './model.js';

const WHY = { key: 'Anthropic did not accept that key.', forbidden: 'That key cannot use Claude Managed Agents.', credit: 'That account has no credit.', offline: 'Anthropic could not be reached.' };
export const explain = (e) => WHY[e?.kind] ?? `Anthropic answered: ${e?.message ?? e}`;

/** Checks the key with a free question before keeping it. An empty answer takes the saved one away. */
export async function saveWorksKey({ home, askSecret, print, makeApi = (key) => new Api({ key }) }) {
  const saved = readSettings(home);
  if (!saved) { print('Link this computer first: "ledgerchat-agent link".'); return false; }
  print('Works in the cloud use your own Anthropic account. Make a key only for this at platform.claude.com, with its own spending limit.\nWhat you ask for goes from this computer to Anthropic. It stays there until you press "Received" on a work.');
  const key = (await askSecret('Paste the key (it is not shown; empty takes the saved one away): ')).trim();
  if (!key) { delete saved.anthropicKey; writeSettings(home, saved); print('This computer no longer has a key for works.'); return true; }
  if (!looksLikeKey(key)) { print('That is not an Anthropic API key: it starts with sk-ant-. Nothing was saved.'); return false; }
  try { await makeApi(key).check(); } catch (e) { print(`${explain(e)} Nothing was saved.`); return false; }
  print(`Saved in ${writeSettings(home, { ...saved, anthropicKey: key })}. Start the agent again to use it.`);
  return true;
}

const TRY = { v: 1, goal: 'Name three public parks in Madrid that are larger than 50 hectares, with their size and where you read it.', done: ['There are exactly three, each with its size and a source'], cap: 50, web: true, quotes: [], lang: 'en' };

/**
 * One real work, to prove the promise everything else rests on: that it goes on when this program is gone.
 * `start` creates it and ends; `collect`, run later, brings the answer and erases it.
 */
export async function tryWork({ home, step, api, model = DEFAULT_MODEL, ask, print, now = () => Date.now() }) {
  const file = join(home, 'works-try.json');
  if (step === 'start') {
    if (existsSync(file)) { print('There is one already. Run "ledgerchat-agent works-try collect".'); return false; }
    print(`This is a real work in your Anthropic account, with ${model}. It can cost up to about $${(TRY.cap / 100).toFixed(2)}:\n  ${TRY.goal}`);
    if ((await ask('Type YES to spend it: ')).trim() !== 'YES') { print('Nothing was done.'); return false; }
    const agent = await api.createAgent(agentSpec({ web: true, model }).spec);
    const environment = await api.createEnvironment(environmentSpec({ web: true }));
    const mark = randomBytes(8).toString('hex');
    writeFileSync(file, JSON.stringify({ agent, mark, at: now() }), { mode: 0o600 });
    const session = await api.createSession({ agent, environment, cents: TRY.cap, title: 'Ledger Chat works-try', mark, events: [outcome(checkOrder(JSON.stringify(TRY)))] });
    writeFileSync(file, JSON.stringify({ agent, mark, session, at: now() }), { mode: 0o600 });
    print('Started, and this program ends now. Turn the computer off if you like. In ten minutes: "ledgerchat-agent works-try collect".');
    return true;
  }
  if (!existsSync(file)) { print('There is nothing to collect. Run "ledgerchat-agent works-try start".'); return false; }
  const t = JSON.parse(readFileSync(file, 'utf8'));
  const found = await api.findSession({ agent: t.agent, mark: t.mark, since: t.at - 3600_000 });
  print(`Found by its mark: ${found ? 'yes' : 'NO'}${t.session ? ` (${found === t.session ? 'the same one' : 'NOT the same one'})` : ''}`);
  const session = found ?? t.session;
  if (!session) { rmSync(file); print('It was never created, so it cost nothing.'); return false; }
  const s = await api.session(session);
  const events = await api.events(session);
  const pause = events.filter((e) => e.type === 'idle').at(-1);
  const p = progress(events.filter((e) => e.type === 'said').map((e) => e.text));
  print(`State: ${s.status}${pause ? ` (${pause.why})` : ''} · check: ${s.outcome ?? 'none'} · cost: ${s.cents === null ? 'not said' : `$${(s.cents / 100).toFixed(2)}`} · steps: ${p.total ? `${p.step}/${p.total}` : 'no plan written'}`);
  if (s.status === 'running' || s.status === 'rescheduling') { print('It is still going. Try again in a few minutes.'); return false; }
  const text = await api.result(session);
  print(text ? `\n${text}\n` : 'It wrote no result.md.');
  await api.erase(session);
  let gone = false;
  try { await api.session(session); } catch (e) { gone = e instanceof ApiError && e.kind === 'missing'; }
  print(`Erased from Anthropic: ${gone ? 'yes, it is no longer there' : 'NOT confirmed'}`);
  rmSync(file);
  return Boolean(text) && gone;
}
