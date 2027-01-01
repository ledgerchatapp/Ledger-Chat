# Living chats: a work in each chat, done in the cloud by the person's own agent

1 January 2027. **Built, off.** `NEXT_PUBLIC_LIVING_CHATS` decides at build time: `pilot` shows it to the accounts of `AGENT_PILOT_ACCOUNTS`, `1` to everyone, anything else to nobody. Plan: `docs/plan/PROMPT_CHATS_VIVOS_2027-01-01.md`. What is proved and what is not: `docs/audit/VERIFICATION_2027-01-01_CHATS_VIVOS.md`.

## 1. What a person gets

- **Ask for a work** from a chat with one person: holding it in the list, from its + menu, or holding a message in it. What they want, how they will know it is right, how much at most ($0.50 to $5), and whether it may use the web.
- **How it goes, under the chat's name:** Working 3/5, Needs you, Paused at its limit, Ready. The number is how many steps of its own plan it says are finished. With no plan there is no number, and nothing moves by itself.
- **Works,** above the list: all of them, what needs the person first.
- **The night:** "I am going to sleep", an hour, and the most it can cost until then. Not one message before; one at the hour. If nothing happened, none.
- **Received:** it is erased from Anthropic and from the agent.

Nothing in it is there to bring people back: no streaks, no points, no reminders. Progress never rings. If people look at it in the middle of the night, it has failed (plan, section 7).

## 2. Where things go

```
phone ── /work K7Q2 …, end to end encrypted ──▶ the person's agent (their computer or their machine)
                                                  └── their Anthropic key, the words ──▶ api.anthropic.com
phone ─────────────── nothing new ─────────────▶ Ledger Chat
```

| | Where | Who can read it |
|---|---|---|
| Which chat a work came from | This device (`ledger_works_<account>`) | Nobody else: not the agent, not Anthropic, not the person's other devices |
| The words of the order and the answer | The chat with the agent; the agent's computer until Received; Anthropic until Received | The person, whoever has that computer, Anthropic |
| The Anthropic key | The agent's computer, mode 600 | Whoever has that computer |
| How a work stands | Nowhere apart: it is worked out from the messages of the agent (`lib/works/board.ts`) | |

**Why it needs the agent.** A browser cannot start a session: on 1 January 2027 `OPTIONS /v1/sessions` and `/v1/agents` answer 405 with no CORS headers, while `/v1/messages` answers 200. `scripts/ops/anthropic-cors.mjs` asks every week. Passing the key or the order through a server of ours would break `AGENT_ON_PHONE.md` §2, so it is not done.

**Anthropic keeps a session until it is erased.** Its documentation gives no other limit and says zero retention does not apply. The "30 days" of `/agent/chat` is not true here, and the screen does not say it.

## 3. What can go wrong

| Risk | What stops it | What is left |
|---|---|---|
| Paying twice | The intention is on disk before the session is made, with a mark Anthropic keeps in its `metadata`; a lost answer is looked for by that mark before making another. Tested by dying before and after every write | If Anthropic listed a session more than a minute late, there could be two |
| Spending more than said | Each session has its own `budget`, enforced by Anthropic | The request in course can go over; Anthropic's example is three cents in fifty |
| A web page or a message that gives orders | The agent has no way to act outside: `read`, `write`, `web_search`, `web_fetch`; no shell, no connectors. With someone's words in it, no web and a closed network | It can still give a wrong answer. A page could make it visit an address with words of the order in it: only the person's own |
| What a work writes looks like an approval | Every message of a work begins with `Work` or `Report`, and blank lines, arrows and numbered options of its text lose their shape | |
| An order taken as the answer to an open approval | Orders are recognised first | |
| A card from last week | Its buttons are there only while nothing newer was said about that work | |
| A recovery phrase in the order | `lib/safety/secret-guard.ts` stops it and asks | |
| Waiting all night for a permission | There are none: `always_allow` on tools that cannot act, and what needs the person is written as a decision | |
| A message at night | The bridge refuses it, whoever sends it. Writing to the agent at night is being awake: it answers for five minutes | With the computer off at the hour, the report comes when it is back |

## 4. The messages

Grammar: `packages/ledgerchat-agent/src/works/message.js` and `order.js`; the other side, `lib/works/protocol.ts`. `test/unit/works/protocol.test.ts` runs the real package against it. An app that does not know them shows a notice with its button.

| From the agent | |
|---|---|
| `[Name] Work K7Q2 working 3/5 $0.41` + text + `→ /stop K7Q2` | States: `queued working asks parked ready failed stopped erased` |
| `[Name] Work K7Q2 asks $0.12` + question + `1) A   2) B` | |
| `[Name] Work K7Q2 part 2/4` + text | A piece of a long answer |
| `[Name] Report 2027-01-02` + works, with a blank line between them | The morning |

| From the phone | |
|---|---|
| `/work K7Q2 1/2` + a piece of JSON | The code is made by the phone; the same code is the same work |
| `/answer K7Q2 2`, `/cap K7Q2 200`, `/done K7Q2` | |
| `/night <UTC> <date> <hour>`, `/night off` | The moment, and the date and hour as the phone says them: the agent can be in another time zone |

## 5. Differences from the plan

- **It asks every minute and keeps no line open.** The plan said a stream. A work lasts minutes or hours and says at most one thing every quarter of an hour; asking is simpler and survives a laptop that sleeps.
- **The decision on the outcome:** two rounds of the grader and not three, to spend less.
- **`/cap` was added:** without it, a work at its limit was lost.
- **The report can be followed by what a task on the computer had to say,** each in its own message. Of works there is one.

## 6. Before turning it on

1. **F0, with a real key:** on the computer with the agent, `ledgerchat-agent works-key`, `works-try start`, turn it off for ten minutes, `works-try collect`. It costs less than $0.50. Nothing else is worth doing until this works.
2. `AGENT_KEY_PEPPER` on the server, and one agent linked.
3. `NEXT_PUBLIC_LIVING_CHATS=pilot` and the accounts in `AGENT_PILOT_ACCOUNTS`; build again.
4. The privacy policy (OD-8, for counsel; `lib/docs/pages/legal.ts` is not touched). Proposal: *"If you link your own agent and ask it for a work, the words you choose go from your device to your agent, end-to-end encrypted, and from your agent to Anthropic, PBC, under your agreement with them. They do not pass through our servers. Anthropic keeps them until you erase them with Received."*
5. To turn it off: empty the variable and build again. What is going on goes on; the agent still tells it in its chat, as notices.

## 7. Known limits

- With every computer off, the phone does not hear of a work until the agent is back, unless it runs on a machine that is always on (`packages/ledgerchat-agent/docker/Dockerfile`, not tried).
- The key is put in with a command. Before it is for everyone, it has to be part of the first opening of the agent.
- On another of the person's devices a work shows without its chat.
- Not in groups.
- An agent and an environment stay in the person's Anthropic account. They cost nothing and can be archived there.
