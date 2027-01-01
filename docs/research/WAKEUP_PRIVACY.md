# Wake-ups that say nothing: one speed for everybody

**Status: research, second version, 1 January 2027.** Class (d), our proposal. It is simulated, not deployed: **no part of this
runs in the chats of Ledger Chat, it has never run on a real phone, and no cryptographer from outside has reviewed it.** Until
that changes, nobody may write that Ledger Chat hides who talks to whom. This continues [BLIND_MAILBOXES.md](BLIND_MAILBOXES.md).

In short:

- **The design we published here on 24 December does not hold.** We had given 1.4 % of people found in 14 days. In the same model
  a better attack finds 10.5 % in 90 days, and 92 % if people answer on the spot; with the model corrected, 14.3 %. It also uses a whole
  battery every day by our own figures, not 2.19 % of one.
- **What replaces it is simpler: one speed.** The phone does the same at the same minutes with the application open or closed. The
  attack is left with pure chance, 1 in 255, after 14 days and after 90.
- **It costs waiting, and nothing makes that go away.** Ten minutes on average with a wake-up every twenty, with the application
  open too, and hours for a long text with the boxes we have today.
- **The real client does it.** In 64 real programmes and their real packets we found nothing that tells who talks to whom. One small request
  on opening the application was enough to find 78 %.
- **The central idea is not ours.** Groove published it in 2022 and ran it on a phone. Section 8 says what may be new.

## 1. The problem

A private mailbox hides *which box* a phone reads. It does not hide *when* it reads, and a phone that reads because somebody wrote
to it says so with the hour. `BLIND_MAILBOXES.md` §5 measured the cost: an attacker who knows only the minutes each phone was awake
found the other person in 82 % of pairs in a day, with the cryptography intact.

Three can see those minutes: the server that holds the mailbox, whoever watches the network, and, for the wake-ups that a push
causes, Apple or Google.

## 2. What was wrong in the version of 24 December

It gave the phone two speeds: a timetable while the application was closed, and a round every two seconds while it was open, with
decoy sessions so that being open said nothing. We attacked it again.

| It said | What we found |
| --- | --- |
| The full design costs 2.19 % of the battery a day | That counts the wake-ups alone. Its decoy sessions, and the reading after closing, keep the radio on 10.4 hours a day: 99 % by the same model |
| With the application opened on a notification, the attack finds 20.8 % in 14 days | 99.7 %. The attack looked at the minutes of a session, and the answer is in the minute it *starts* |
| The full design leaves 1.4 %, near the floor | 2.1 % in 14 days and 10.5 % in 90. And it assumed that people take 25 minutes to answer, in that row only. Without that, 92.0 % |
| An open application runs at full speed | In the simulation it sent at full speed and never received at full speed |
| No other system makes the waking itself independent of the traffic | Groove does, since 2022 (§8) |
| The platform drops wake-ups by the state of the device, not by our traffic | Apple says that an application nobody has opened for a while stops getting them (§7) |
| A wake-up moves 2.73 KB | It left out the 1,068 bytes of the write. Writing only when there is something to say would give it away |
| Reading on after closing makes it worse, 11.0 % against 1.7 % | We compared with the wrong line of our own table. It made it better, 11.0 % against 20.8 % |

The December model is still in `scripts/blind/presence.c`, as it was, and gives its old figures, within the error, under its old attack.

| the designs of December, attacked again | old attack, 14 days | new attack, 14 days | floor | new attack, 90 days | floor | radio on |
| --- | --- | --- | --- | --- | --- | --- |
| timetable + application opened | 20.7 ± 0.6 % | **99.7 ± 0.1 %** | 1.1 ± 0.1 % | **100.0 ± 0.0 %** | 1.3 ± 0.2 % | 1.1 h/day |
| + reading on after closing | 10.4 ± 0.3 % | **88.2 ± 0.8 %** | 1.1 ± 0.1 % | **100.0 ± 0.0 %** | 1.1 ± 0.2 % | 5.8 h/day |
| + decoy sessions | 1.8 ± 0.2 % | **19.1 ± 0.7 %** | 1.3 ± 0.1 % | **92.0 ± 0.6 %** | 1.4 ± 0.2 % | 10.4 h/day |
| + answers 25 minutes later, "the full design" | 1.3 ± 0.1 % | **2.1 ± 0.2 %** | 1.3 ± 0.1 % | **10.5 ± 0.7 %** | 1.3 ± 0.1 % | 10.4 h/day |

## 3. One speed

> At the minutes of a public timetable, every phone writes its four boxes, waits for the round to close, and reads the last six
> rounds. It does this with the application open or closed, with a message or without one. It does nothing else, ever.

Opening the application shows what the last wake-up brought. What you write leaves at the next one.

**Why it says nothing.** Call *A* everything people do: who writes to whom, when they read, when they open the application. Call *D*
what happens to the devices: coverage, battery, which wake-ups the platform delivers. Call *R* the trace: the moment, the size and
the destination of everything each device sends and receives. With one speed, *R* is a function of the timetable and of *D*. So *A*
can reach *R* only through *D*, and by the data-processing inequality

> I(A ; R) ≤ I(A ; D).

If the platform delivers without regard to what people do, the right side is zero and the trace says nothing, whatever the
attacker can compute and however long it watches. If not, the trace never says more than the platform's own decisions do. It holds
against a server that drops or delays messages to see who reacts, because nothing in the trace reacts. What is *inside* each request
is another matter, and rests on AES as in `BLIND_MAILBOXES.md` §3.

**Two speeds cannot do this.** If opening the application changes the traffic, *A* is in *R* directly, and all that is left is to
bury it in decoys. That is the anonymity trilemma of Das and others: strong anonymity is paid in latency or in bandwidth. Our first
design said that it paid neither, and that should have warned us.

**Four conditions, and it needs all of them:**

1. **The whole application, not only the mailbox.** A photo, a price or a list of contacts asked for on opening says that it was opened.
2. **Nothing reacts.** A failed wake-up is not tried again until the next one, and a notification fetches nothing.
3. **Always the same work.** Four boxes written and six rounds read, also after missed wake-ups.
4. **The platform delivers without regard to use.** On an iPhone this is not so, nor on an Android as it comes (§7), and it is the weak point.

One thing it does not hide: the phone's own system knows when the application is on the screen. What of that leaves the phone for
Apple or Google is not verified.

## 4. The attack

The attacker sees, for each of 256 devices, the minutes when it did something and whether it was at full speed. It must name each
person's correspondent among 255. It makes 28 attempts and **keeps whichever did best, which is more than it could know to do**:

- **Minutes together** (10): the attack of December, as it was.
- **Starts** (12): after one phone begins, does the other begin when an answer would come, more than everybody else does? Comparing
  with everybody else takes out the hours of the day and the timetable, which are the same for all.
- **Presence** (6): in each period, was the phone there? It compares what is left after taking out the hour and how busy each person is.

Every figure is read against its **floor**: the same attack with the same hindsight, scored against pairs drawn at random, where
there is nothing to find. Today's messengers must lose and the floor must stay near chance (0.39 %), or the attack is broken.

## 5. What it finds

Percent of people whose correspondent is found. 256 people, a wake-up every 20 minutes, people who take 5 minutes on average to
open a notification, the same in every row. 20 runs of 14 days and 10 of 90; ± is the standard error.

| design | 14 days | floor | 90 days | floor | radio on | battery/day | mean wait |
| --- | --- | --- | --- | --- | --- | --- | --- |
| today's messengers | 99.9 ± 0.1 % | 1.4 ± 0.2 % | 100.0 ± 0.0 % | 0.8 ± 0.3 % | – | – | 0 min |
| timetable, full speed when open | 81.3 ± 0.6 % | 1.1 ± 0.1 % | 100.0 ± 0.0 % | 1.0 ± 0.1 % | 1.1 h/day | 12.9 % | 10 min |
| + reading on after closing | 14.3 ± 0.7 % | 1.3 ± 0.1 % | 87.4 ± 0.7 % | 1.0 ± 0.1 % | 6.4 h/day | 62.3 % | 3 min |
| + decoy sessions, our first design | 2.5 ± 0.2 % | 1.4 ± 0.1 % | 14.3 ± 0.6 % | 1.1 ± 0.1 % | 12.1 h/day | 114.8 % | 2 min |
| **one speed** | 0.4 ± 0.0 % | 0.4 ± 0.0 % | 0.4 ± 0.0 % | 0.4 ± 0.0 % | only at wake-ups | 2.9 % | 14 min |
| one speed, with two shared hours | 0.4 ± 0.0 % | 0.4 ± 0.0 % | 0.4 ± 0.0 % | 0.4 ± 0.0 % | only at wake-ups | 7.6 % | 11 min |

1. **The timetable alone is worth almost nothing** if the application speeds up when it is opened.
2. **Decoys buy time, not privacy.** They look good after two weeks. People talk to the same people for years.
3. **One speed is exactly chance**, because all the traces are the same trace. This is not a measurement of how good the attack is:
   there is nothing in front of it.
4. **Shared hours** are a timetable with a wake-up every minute from 13:00 to 14:00 and from 21:00 to 22:00, for everybody. A message
   waits a minute there, and it is still a function of the clock.

How fast people answer moves the first rows and not the last. At 14 days, 10 runs:

| design | answer in 1 min | in 5 min | in 25 min |
| --- | --- | --- | --- |
| timetable, full speed when open | 93.4 ± 0.5 % | 80.3 ± 0.9 % | 31.7 ± 1.1 % |
| + reading on after closing | 16.4 ± 0.4 % | 13.0 ± 0.7 % | 9.5 ± 0.9 % |
| + decoy sessions, our first design | 2.7 ± 0.2 % | 2.3 ± 0.2 % | 1.9 ± 0.2 % |
| **one speed** | 0.4 ± 0.0 % | 0.4 ± 0.0 % | 0.4 ± 0.0 % |

### The same with real programmes

A simulation only finds what its author thought of. So we also ran the real client and the real servers: 64 clients, each a process with its
own address, 4 servers, and every packet between them captured from the kernel (`npm run blind:real`). The messages were really sealed, carried and
opened. The people were a script, everything ran on one computer, and time went 600 times faster, so that a wake-up every 20 minutes is the
round of 2 seconds that the servers have. 14 days of theirs are 34 minutes.

Half of the clients kept to one speed. The other half broke condition 1 in the smallest way we could think of: opening the application
made one request of 91 bytes. Sixteen attacks looked at the times and the sizes of the packets, by the minute and by the millisecond.

| | opening asks for 91 bytes | one speed |
| --- | --- | --- |
| packets, in 1,002 wake-ups of 32 clients | 426,591 | 416,832 |
| what each wake-up sends | one write, twelve readings | one write, twelve readings |
| people found, by the best of the 16 attacks (chance is 3.2 %) | **78.1 %** | 15.6 % |
| probability of it being luck, paying for 16 attacks | 0.0001 | 0.26 |
| messages that arrived, of those sent in time to | 1,761 of 1,761 | 1,767 of 1,767 |

**One request is enough to lose it.** At one speed there is nothing to compare but milliseconds, and one of the sixteen attacks, clients that are
late together, gave 15.6 % with p = 0.05. We wrote down the test before gathering new data, drew who talks to whom so that it had nothing to do
with the order in which the programmes start, and ran 64 clients at one speed: 833,664 packets. It gave p = 0.26. It was luck, and the other
fifteen found nothing either. With 32 pairs that rules out a large leak in the times, not a small one.

The two outputs and the rule: [`docs/evidence/2027-01-01-blind-real.md`](../evidence/2027-01-01-blind-real.md).

This is one computer and a script. It says that the programme does what §3 asks of it, and nothing about phones.

## 6. What it costs

One wake-up is a write of 1,068 bytes and six rounds of 2,792 in a hall of 1,024 boxes: 17.4 KB, from the sizes in `lib/blind/wire.ts`.
Bodies only.

**Battery: modelled, never measured.** The LTE radio of Huang and others (MobiSys 2012) on 11.5 Wh: 0.31 J to wake it and 1.06 W until
11.6 s after the last byte. We add 4 seconds for the round to close between writing and reading.

| period | wake-ups/day | battery/day | KB/day | mean wait, all delivered | mean wait, two an hour |
| --- | --- | --- | --- | --- | --- |
| 5 min | 288 | 11.75 % | 5,012 | 2.5 min | 53 min |
| 10 min | 144 | 5.87 % | 2,506 | 5 min | 45 min |
| 15 min | 96 | 3.92 % | 1,671 | 7.5 min | 38 min |
| 20 min | 72 | 2.94 % | 1,253 | 10 min | 30 min |
| 30 min | 48 | 1.96 % | 835 | 15 min | 15 min |
| 60 min | 24 | 0.98 % | 418 | 30 min | 30 min |

The waits are for a message written at any moment. In a conversation they are about four minutes longer, because answers are written just
after a wake-up. **A wake-up dropped is paid twice**, by the writer and by the reader, so the best period is the one that the platform
really delivers: at two an hour, asking for two beats asking for three.

**Long texts are slow, and we had not seen it.** A box carries 216 bytes, and the next part leaves when the one before has been answered
for. At a round every two seconds nobody notices. At one every twenty minutes, a text of 500 letters needs 5 wake-ups, about an
hour and a half, and one of 1,000 needs 9, almost three hours (`test/unit/blind/wake.test.ts`, with the real envelopes). Boxes of 4 KB
would carry both in one wake-up for 3.4 MB a day reading one round, or 14.9 MB reading six. Calculated, not built.

**The laboratory's client does this** since 1 January (`BlindClient.wake`): it seals and prepares everything before its moment, writes, waits
for the round to close and reads. It has not been tried on a mobile network. Before a hall is full, the server has to change too: its brake
lets four readings a round through for each person, and this needs six.

## 7. On a real phone

**iPhone.** Apple's documentation asks for no more than two or three background pushes an hour. Its engineers put it at one or two an hour for
all the applications of the device together, none of them guaranteed, and none after the person force-quits the application or
[has not opened it for a while](https://developer.apple.com/forums/thread/776933). That last one breaks condition 4. We simulated it, one speed, 90 days:

| wake-ups that arrive | attack | floor | mean wait | 95 in 100 wait less than |
| --- | --- | --- | --- | --- |
| 2 of 3, at random | 0.9 ± 0.2 % | 1.0 ± 0.2 % | 33 min | 79 min |
| 1 of 3, at random | 1.0 ± 0.2 % | 0.9 ± 0.1 % | 96 min | 237 min |
| 1 of 3, and all of them with the application open | 1.1 ± 0.3 % | 1.2 ± 0.2 % | 84 min | 214 min |
| 1 of 3, and 9 of 10 in the hour after using it | 0.7 ± 0.1 % | 0.9 ± 0.1 % | 36 min | 106 min |
| 1 of 10, and 9 of 10 in the hour after using it | 1.1 ± 0.3 % | 0.7 ± 0.1 % | 56 min | 196 min |

The attack does not tell any of these from its floor. That is not a proof: these are ten runs of an attack of ours. Broken on purpose, it
shows: when people open the application once a day, and of the wake-ups only 1 in 50 arrives unless they have just used it, the attack finds 1.4 ± 0.2 % against
a floor of 0.8 ± 0.1 %. Reading six rounds instead of one is what keeps the waits down: with 1 of 3 arriving, 96 minutes on average and not 177.

Another road is an ordinary notification that the application's extension opens and hides. It needs an entitlement that Apple gives on request,
with end-to-end encrypted messaging among the uses it lists. Developers write that they have waited [for months](https://developer.apple.com/forums/thread/860032). Not tried.

**A web page on an iPhone cannot do any of this.** WebKit allows [no silent pushes](https://webkit.org/?p=16535) and withdraws the permission of a page that
does not show a notification for each one. It needs a native application, and ours is not started.

**Android breaks condition 4 too**, and our first draft of this section had missed it. An exact alarm wakes the application [even in Doze](https://developer.android.com/training/monitoring-device-state/doze-standby),
with no push and so with nothing for Google to deliver, and since Android 14 the person [has to grant it](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms). But the system counts how much each application
is used: [ten alarms an hour](https://developer.android.com/topic/performance/power/power-details) for one of habitual use, two for a frequent one, one for a rare one, and no network for that one. LINE
[measured the effect](https://speakerdeck.com/line_devday2021/aim-at-100-percent-push-notification-knowledge-obtained-by-data-analysis) on its notifications in 2021: 94.9 % arrived in a minute for the applications most used, and 62.7 % for the least. The way out is for the
person to [exempt the application](https://developer.android.com/topic/performance/appstandby) from battery saving, and then these limits do not apply. Android is still the place to begin, with that exemption.

## 8. What is ours and what is not

**Not ours: a phone whose timetable does not depend on who it talks to.** [Groove](https://www.usenix.org/conference/osdi22/presentation/barman) (OSDI 2022, §5.1) requires it, explains why a change that
depends on a contact is unsafe, and measured it on a Pixel 4: about 100 MB a month and 16 % more consumption than an idle phone. It is also
ahead of us in scale. Fixed traffic with fake requests is in [Talek](https://arxiv.org/abs/2001.08250) (ACSAC 2020), which says plainly that it does not hide when a user is online.
Notifications inside the protocol are in [Myco](https://eprint.iacr.org/2025/687) (IEEE S&P 2025) and [PingPong](https://arxiv.org/abs/2504.19566) (2025).

**What we have not found published**, and we have not read everything, so *not verified*:

- How much a fixed timetable loses when people open the application on a notification, in figures, and that decoys only delay it.
- The bound of §3 used as a test for a phone: it says what to measure on the platform, *I(A ; D)*, without attacking anybody.
- What one speed costs on an iPhone in waiting, and in long texts.

None of this is a breakthrough. It is a correction, a rule that is simple enough to check, and the price of it.

## 9. What is not verified, and what would settle it

- **No phone.** The real programmes of §5 ran on one computer. Every battery figure is a model, and the 4 seconds between writing and reading are a guess.
- **No people.** 25 openings a day, four conversations, one correspondent each, 3 answers in 4: all ours. Real people have several
  correspondents, which makes each one harder to find, and habits, which make them easier.
- **The attack is ours.** In December a better one was a week away. For two speeds these figures are a minimum. For one speed the argument
  of §3 does not depend on the attack, and its weak point is condition 4.
- **No review.** No cryptographer from outside has read §3.
- **No second organisation** runs the second server. With both in our hands, nothing here protects anybody from us.

In this order, each one able to stop the next:

| Step | It passes if |
| --- | --- |
| 1. A review of §3 from outside | Nobody finds a way from *A* to *R* that is not *D* |
| 2. Twenty people with Android, ten pairs, four weeks, exact alarms every 20 minutes, half of the time exempt from battery saving | With the exemption 95 % of the wake-ups happen, and the battery is under 5 % a day, measured |
| 3. The same phones: who talks to whom, from the wake-ups alone, against 10,000 pairings at random | The true pairs do not stand out. If they do without the exemption, that is a finding of its own |
| 4. Write, wait and read in one wake-up, on mobile networks | 99 % of the messages arrive in the same wake-up |
| 5. Five iPhones with a native application | The same as 2 and 3. If 3 fails, there is no one speed on an iPhone, and we say so |

## 10. Reproducing it

```
npm run blind:presence
npm run blind:real && python3 scripts/blind/real/analyze.py /tmp/blind-real
npx vitest run test/unit/blind
```

The first takes about twenty minutes on one core and gives every figure of §2, §5 and §7. The second runs the real programmes: 34 minutes, on
Linux and as root, and its figures change a little each time, because nothing in it has a seed. The third checks the tables of §5 and §6 against the code,
and that the real client leaves the same trace in a day of talking, of receiving and of silence.

## 11. Sources

- Ludovic Barman, Moshe Kol, David Lazar, Yossi Gilad and Nickolai Zeldovich, **Groove: Flexible Metadata-Private Messaging**, OSDI 2022.
  Read in part: the abstract, §5.1 and §8.2.
- Raymond Cheng et al., **Talek: Private Group Messaging with Hidden Access Patterns**, ACSAC 2020.
  Read in part: §1, §3.2 and §4.1.
- Darya Kaviani, Deevashwer Rathee, Bhargav Annem and Raluca Ada Popa, **Myco: Unlocking Polylogarithmic Accesses in Metadata-Private
  Messaging**, IEEE S&P 2025. Read in part: the abstract and extracts.
- Peipei Jiang et al., **Metadata-private Messaging without Coordination** (PingPong), arXiv 2504.19566, 2025. Read in part.
- Debajyoti Das, Sebastian Meiser, Esfandiar Mohammadi and Aniket Kate, [**Anonymity Trilemma: Strong Anonymity, Low Bandwidth Overhead,
  Low Latency — Choose Two**](https://eprint.iacr.org/2017/954), IEEE S&P 2018.
- Junxian Huang et al., **A Close Examination of Performance and Power Characteristics of 4G LTE Networks**, MobiSys 2012: the energy of §6.
- Apple, *Pushing background updates to your app*, and its engineers in the developer forums:
  [776933](https://developer.apple.com/forums/thread/776933), [837675](https://developer.apple.com/forums/thread/837675). Read on 1 January 2027.
- WebKit, [*Meet Declarative Web Push*](https://webkit.org/?p=16535). Android, *Doze and App Standby* and *Power management resource limits*.
- `BLIND_MAILBOXES.md` §4 for the private reading: Boyle, Gilboa and Ishai, CCS 2016.
