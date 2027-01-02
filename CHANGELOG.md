# Changelog

All notable changes to Ledger Chat will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### On a phone the app is one solid piece, and Private Notes works there (2 January 2027)

- **Private Notes:** its book could not be seen in dark mode, the name was cut with large letters, the Send button was an oval, and with the keyboard open the list of chats and its tab bar showed below. Its field did not grow on an iPhone before iOS 26.2. All of it is fixed, and the last note stays in sight when the keyboard opens.
- **In a chat** the notice of the encryption is one line, and Details says the rest. «Say hello» takes a fifth of what it took. The strip «Aztec Alpha · cUSDC, real value, capped» is gone; its warning is still accepted before each payment.
- **On phones only:** bars, tab bar, field and sheets are opaque and without blur; a chat and the notes come in from the side; the bar of the system and ours are one colour in dark mode; and a finger that stays on a photo or a button no longer opens the menu of the browser. A computer keeps the glass.
- Not tried on a real phone: `docs/audit/VERIFICATION_2027-01-02_MOVIL_SOLIDO.md`.

### In a private window of Safari the chat says what happens (2 January 2027)

- There a page can keep its settings and not its messages, so the chat does not open. It said «try again», which changes nothing. It says now that it is
  the window, and what to do, in the five languages. The same with the network of today and with our own engine.

### A server of one's own in one container opens its chat again (2 January 2027)

- Since 31 December the single container (`selfhost/one`) told its message server and its relay an address with a `}` too many, and they turned every
  browser away: nobody could open the chat. It reads a value inside another as docker compose does. The server in parts (`selfhost/ledgerchat`) was fine, and
  no image was published in between.
- It gives up, for its machine to start it anew, when one part falls twelve times in five minutes, or all of them three times each. It counted the falls of
  all together, and with the server of the group calls there was one more part to count.

### A phone whose storage does not answer for a moment stays in its group (2 January 2027)

- If the storage of the phone did not answer just as our own engine read its keys, it took a change in the group for one that was not for it, left the group and came back in, and what was said in between could be lost. Now it reads again, up to three times.
- Off on ledgerchat.org, like the rest of the engine, so it has happened to nobody. Not tried on a real phone with its storage full.

### Whoever was put out of a group before the change of network stays out (2 January 2027)

- Somebody put out of a group on the old network came back to it when its owner opened the app on another device that had not heard. Our own messages are still off on ledgerchat.org, so it has happened to nobody.
- The groups of before go on once the old network has been heard whole, or after a day of trying, or when it has closed. Until then they can be read.
- `docs/audit/VERIFICATION_2027-01-02_MOTOR_EN_RAILWAY_Y_EXPULSADOS.md`.

### What was still in the old message network is collected (2 January 2027)

- On the day that the chat moves to our own network, what somebody was sent in the old one with the app closed would never have arrived. Now the app asks for it when it opens, and every six hours until 1 February. In the test, 200 of 200 messages arrive; without it, none.
- The old engine is opened to receive and nothing else. What it sends does not leave the browser and what it writes does not reach the disk, so going back finds everything as it was.
- If something may be missing, the chat says so and offers to try again.
- A message could be passed over when the last one read had disappeared and its row was used again. Fixed.
- Off on ledgerchat.org, like the rest of the engine. Not tried yet against the real network of XMTP. `docs/audit/VERIFICATION_2027-01-02_ULTIMA_RECOGIDA.md`.

### An answer to a ticket reaches the person (2 January 2027)

- When Ledger Chat answers a ticket opened in the app, the person gets a notification that opens that ticket. It says the reference and never what was written. Before, they only saw the answer if they went back to Support.
- With the ticket open, the answer appears on its own, and what the person was writing stays.
- Two quick taps on «Send ticket» made two tickets. They make one.
- Tapping an alert of a ticket, of the operator's panel or of the status page opens that page, also with the chat open. It only brought the chat to the front.

### Every screen on every device (1 January 2027)

- Communities have the letters and the headers of the rest of the app. A channel says where one is in one line, and what can be done with a member or a channel is behind «⋯».
- In the docs on a phone the search is no longer drawn over the name of the product, and no headline breaks a word in two.
- The first step after signing up is whole: its title was over the progress bar, and its button under the foot of the screen.
- Sign in on a computer is drawn at 80 % and not at 67 %: its smallest letters were 7.7 px.
- Folders, communities in common and a new device open as a card in the middle on a tablet or a computer, and not from one side of the window to the other.
- On an iPhone held sideways nothing is under the camera, and the emoji panel shows emojis.
- The notice to install stands over the message field and the tabs, not on them.
- «How it works» on a phone shows the example card whole, and leaves room to read each step.
- In dark mode a button that is off can be read. The footer of the public pages is in the reader's language.
- `scripts/ui/estructura.mjs` measures it on fourteen devices. `docs/audit/VERIFICATION_2027-01-01_PANTALLAS_TODAS.md`. Not seen on real phones yet.

### The wake-ups of the laboratory, attacked again (1 January 2027)

- The design that `/lab` showed since 24 December does not hold: a better attack finds 14.3 % of the people in 90 days. By its own
  model it also used a whole battery a day, not 2.19 %. The page says so.
- What replaces it has one speed: the phone does the same at the same minutes with the application open or closed. In the simulation the attack is left with pure
  chance. The price is waiting, also with the application open, and hours for long texts with the boxes of today.
- The central idea was published before, in Groove (OSDI 2022), and the document says so. `docs/research/WAKEUP_PRIVACY.md`, `docs/audit/VERIFICATION_2027-01-01_DESPERTARES.md`.
- The client of the laboratory writes, waits and reads in one wake-up, and `npm run blind:real` looks for who talks to whom in the packets of 64 real clients. One request of
  91 bytes on opening the application finds 78 %; without it, nothing above chance.
- Only the laboratory changes. The chats do not work this way, and nobody has tried it on a phone.

### Dark mode (1 January 2027)

- The whole app in dark, for whoever wants it: chats, settings, calls, communities, the private wallet and the public pages, with the logo in its night version.
  Light is what there was and what there is by default; nothing looks at what the device prefers.
- It is turned on in Settings, Chat appearance, or at the foot of the public pages. The choice goes with the account to the other devices.
- Light is the same as before: every stylesheet paints the same colours (`test/unit/theme/light-stays.test.ts`).
- Codes to scan, photos, the camera, video calls and games look the same in both modes. On paper it is always light.
- `docs/design/DARK_MODE.md`, `docs/audit/VERIFICATION_2027-01-01_MODO_OSCURO.md`. Not seen on real phones, in Safari or in Firefox yet.

### On a phone everything is as large as in Signal (1 January 2027)

- Letters, icons and buttons are 12 % larger on every page, on iPhone and on Android: a name in the list of chats goes from 15 to 17 points.
- On iPhone the size follows the text size chosen in the phone's settings, as Signal does. Android already did.
- The app no longer stays at half its size, with Safari's page zoom at 50 % or when an installed web app wakes up (WebKit bug 262207).
- Whoever enlarges the page, or uses two fingers, keeps what they chose. Tablets and computers do not change.
- A channel of a community keeps more room for its posts: on a phone of 390 × 844, 407 px where there were 328. On one of 360 × 740 they had 27 % of the height.
- The landing was cut by up to 20 pixels with large text, and the cards of its steps were short in German and Russian. They are not.
- While you write on an iPhone the messages have 238 points where they had 93: no empty strip over the keyboard, and sheets, Settings and notes stand on it.
- On an iPhone a sheet opened from the list came out under the header and the tab bar. Sheets, stories and photos are over everything.
- The lock of the app with a passkey covers everything that was open: a photo, a sheet or a notice stayed over it.
- «New community» and «Scan a code» were cut in New chat on a low screen. They are not.
- `docs/audit/VERIFICATION_2027-01-01_TAMANO_EN_EL_MOVIL.md`. The size was seen on the operator's iPhone; the lines on the keyboard, the sheets, the lock and New chat, not yet.

### The logo, in glass (1 January 2027)

- The two bubbles and their gold are drawn in smoked glass. The outline is the same, point for point. It is on the tab, on the home screen, while the app
  opens, inside the app, in the emails, in the code to sign in, on the card for social networks and in the installer of the agent.
- The codes read as before: 36 of 36 with the old logo and with the new one, at three sizes.
- Android: 1.2.1 (7), with the new icon. It is not on Google Play until the operator signs it.
- `docs/audit/VERIFICATION_2027-01-01_LOGO_DE_VIDRIO.md`. Not seen on real phones yet.

### Living chats: a work in each chat, done while you are away (1 January 2027). Off

- From a chat, or from a message in it, you ask for a work: what you want, how you will know it is right and how much it may cost. Your own agent has it done in Anthropic's cloud, with your own key, and it goes on with the phone and the computer off.
- Under the chat's name you see how it goes: how many steps of its plan are finished, what it needs from you, or that it is ready. Without a plan there is no number.
- "I am going to sleep": nothing rings until the hour you choose, and then there is one message with everything.
- Neither the agent nor Anthropic is told which chat a work comes from, or with whom. Ledger Chat's server receives nothing new.
- It cannot write to anybody, pay, book or publish, and has no web when it carries messages of another person.
- `ledgerchat-agent` 3.5.0. Off for everyone: `NEXT_PUBLIC_LIVING_CHATS`. `docs/design/LIVING_CHATS.md`, `docs/audit/VERIFICATION_2027-01-01_CHATS_VIVOS.md`. Not tried yet with a real Anthropic account nor on a phone.

### The operator's panel keeps itself up to date (1 January 2027)

- A new ticket, a reply, a report or a community to review appears in the panel by itself, and the tab of the browser says how many wait. What the operator
  is writing or has chosen stays. Without the connection it asks every twenty seconds.
- Opening the panel brings three numbers and not three lists. Two quick clicks on «Send answer» are one email.
- Of several changes in the same second, the last one was not told to the open tabs. It is.
- An answer to an email without a subject keeps the subject of the first letter.

### An email to help@ledgerchat.org is a ticket, and a ticket reaches the operator's phone (1 January 2027)

- Whoever writes to help@ledgerchat.org gets an answer at once, in their language and with the number of their ticket. A reply to it joins the same
  ticket, and what the operator answers in the panel reaches their email.
- The operator gets a notification and an email for each ticket, from help@ or from the app, with its reference and never its words. An SMS is possible, and off.
- What a machine sends gets no answer, and neither does an address that cannot be proved. A recovery phrase or a private key is not kept.
- It is off until the operator sets it up: `docs/ops/support.md`. Not tried yet with a real email or a real SMS.

### Our own message engine has one home (1 January 2027)

- The engine and its server are in [Ledger-Chat-Wire](https://github.com/ledgerchatapp/Ledger-Chat-Wire), and no longer here as well. `scripts/wire/source.txt`
  says which commit this app uses, and `scripts/wire/source.sh` brings it. It is still switched off, and nothing changes for anybody who chats.
- With it comes that nothing is written for a device that its account has taken out, while it is still in the group.
- `docs/audit/VERIFICATION_2027-01-01_MOTOR_EN_SU_REPOSITORIO.md`.

### The list of chats does not wait for the messages (31 December 2026)

- Your chats are on the screen as soon as they are read from your device, while the messages open behind. If those took six seconds, the list
  came after seven, and now after one. Nothing is painted before the lock of the app is opened.
- Until they are open the list is there to be read. A chat that you tap opens by itself as soon as it can.
- A file of more than 20 MB said «File sent» also when it was not. It does not.
- A reaction and the key to call again answer to a whole finger, 44 pixels, and look the same.
- `docs/audit/VERIFICATION_2026-12-31_LA_LISTA_ANTES.md`. Not tried on real phones yet.

### The whole of ledgerchat.org can live on a machine of our own (31 December 2026)

- `selfhost/ledgerchat bring` makes ledgerchat.org again on an empty machine from the emergency folder: the app, its database, the messages that wait, the
  relay and the door. `files-home` brings the files from Cloudflare to its disk. `set` and `unset` change what the app is told.
- A server of one's own can make a small copy each ten minutes (`backup --every-10-minutes`), with what is new since the last whole one. If the machine is
  lost, ten minutes are lost and not a day.
- From which country somebody comes in is known from a table of our own, made each week from the lists of the five registries of addresses.
- ledgerchat.org has not moved: it needs a machine. The first version of `bring`, of this same day, must not be used: it could read the database of trials.
  `docs/runbooks/mudanza.md`, `docs/audit/VERIFICATION_2026-12-31_LA_MUDANZA.md`.

### An open app asks for nothing while nobody uses it to know whose account it is (31 December 2026)

- Each open tab asked the server for its session every 15 seconds, also on the front page and with nobody signed in, for a mark that no screen
  showed. Left alone for 50 seconds, `/`, `/chat` and `/connect` made 5, 7 and 5 of those requests; they make none now.

### Group calls through a server of our own (31 December 2026)

- Calls of three people or more can go through a media server that is ours, instead of Cloudflare's. A server of one's own has it from the
  moment it is installed. The screen of the call says whose server it is. ledgerchat.org goes on through Cloudflare for now.
- Whoever carries a group call can keep a sealed piece of it and send it again later. It is not heard again.

### What you saw is what stays: only words are edited (31 December 2026)

- A payment request, a poll, a voice note or a file can no longer be changed with «Edit». Until today, whoever asked for 10 could turn the same card
  into one for 100 after it was seen. The limit for each payment and the screen that asks before paying were always there.
- Messages that mention «group is inactive», «from cursor» or a few words of the network are shown. They were thrown away.
- Our own message engine (off): a phone that changes network while our site is down comes back, for as long as its permission lasts.
- All 22 attacks of the plan have been tried against it: `docs/wire/ATAQUES.md`. `docs/audit/VERIFICATION_2026-12-31_ATAQUES_PENDIENTES.md`.

### A channel can be read with the keyboard open (31 December 2026)

- With the keyboard of a phone open, 29 pixels of 508 were left for the posts of a community. They have a third of the screen or more now, in
  every size. Who can read a public channel stays in one line that never goes away, and a tap opens the whole notice.
- Nothing jumps while `/status`, a channel, its members or the dashboard open. The status page moved half of the screen.
- The keys to call, go back, search, filter and close answer to a whole finger, 44 pixels, and look the same.
- Signing in on a phone held sideways, a tablet or a narrow window is drawn at its size, and not at two thirds.
- Reown (WalletConnect) is not asked for anything until somebody uses a wallet here. Whoever visited some pages without an account was heard.
- `scripts/ui/alcance.mjs` looks for controls that are covered, outside or too small, lists with no room and pages that jump, in seven sizes.
  `scripts/ui/superficies.mjs` counts the screens: 17 of 76 sheets and menus are still looked at by nobody.
- `docs/audit/VERIFICATION_2026-12-31_PANTALLAS.md`. Chromium only, and not tried on real phones yet.

## [0.127.0] - 2026-12-31

### What you delete is deleted, and the timer is the chat's (31 December 2026)

- «Messages will disappear after 10 seconds» was true of one text. The next one stayed for good on both sides, and so did a photo or a voice
  message. The time belongs to the chat now: it is for everything you send there, on all your devices, until you turn it off.
- A message written offline and deleted before the connection came back was sent anyway. It is not.
- A message deleted for everyone, or edited, went on being read in the list of chats, on both sides.
- Your own message can be edited or deleted for everyone as soon as it is sent. Its menu stays inside the screen of a phone.
- An emoji goes where the cursor is, and no longer cuts a long text. A photo or a sticker no longer loses what you were writing.
- The notices at the top are read whole, on a phone and in every language, and stay as long as they take to read.
- Writing draws the text field and not the whole chat: 23 redraws for 20 letters are one, and a letter takes 24 ms instead of 56 on a slow phone.
- A deploy keeps the files of the version before for three days (`scripts/deploy/keep-before.mjs`, off with `KEEP_BEFORE=off`), so an app that
  was open goes on working.
- `docs/audit/VERIFICATION_2026-12-31_LO_BORRADO_Y_EL_TEMPORIZADOR.md`. Not tried on real phones yet.

### A chat locked with a PIN opens again, and a phone rings for more calls (31 December 2026)

- Locking a chat asks for your PIN first, or for a new one if your account has none. It could be locked with no PIN, and then nobody could
  open it: there was nowhere to create one, and the switch was inside. A chat that was left like that opens by itself, without its lock.
- «Forgot your PIN?»: your passkey takes it away, and you choose another one.
- A wrong PIN says that it is wrong. It said that your session had ended.
- A locked chat asks for its PIN from an alert, a contact or the calls too, and not only from the list. A call of a locked chat can be answered.
- With the app closed, a phone now rings for somebody you have only called and never written to, and for a contact with a new phone or with
  the web just put on the Home Screen. That one could take up to a month.
- 719 files that nothing used are gone, 68 MB of them logos of other coins. What every deploy carries in `public/` goes from 126 to 37 MB.
- `docs/audit/VERIFICATION_2026-12-31_PIN_LLAMADAS_LIMPIEZA.md`. Not tried on real phones yet.

### «Yes, it is mine» is a yes (31 December 2026)

- On a phone, the yes to «Is this new device yours?» could be lost after Face ID, and the question came back at each press. It needed our
  server, the secret of the passkey and a piece of the app that a deploy removes. With the passkey of your account on the phone, your face is enough now.
- When it does not get through, it says why: another account's passkey, no connection, a request that was closed.
- Opening your account with its passkey no longer forgets it because our server did not answer.
- `docs/audit/VERIFICATION_2026-12-31_ES_MIO_SE_QUEDA.md`. Not tried on a real iPhone.

### Ledger Chat on a server of your own (31 December 2026)

- `selfhost/ledgerchat install` puts all of it on a machine of yours: messages, files, voice notes, groups, communities and calls between two
  people, with our own message engine. Nothing goes through ledgerchat.org, and accounts are by invitation. No payments there.
- It looks after itself with one program, in English and Spanish: what is wrong and how to put it right, sealed copies that are tried, putting
  them back on another machine, new versions that go back by themselves if they do not work, and closing an account at once.
- One build is for every server, and the address of each is written in it when it is installed: with the images at hand, 35 seconds and
  2 GB of memory, and not 11 minutes and 8 GB. The app takes an eighth of the disk that it took.
- A new version starts beside the one that is there, and this one goes when the other answers. Nobody is turned away, not even by one that is broken.
- `watch` raises what falls or hangs, and tells its owner once of what it cannot put right.
- The page `/server` tells everybody who runs it, what it can see and what it cannot.
- `docs/audit/VERIFICATION_2026-12-31_SERVIDOR_PROPIO_OPTIMO.md`: before and after, and what has not been measured.
- On ledgerchat.org one thing changes: after the site starts again, a session that was closed is good for one second at most, and not for fifteen.
- All of it in one container too, for a Raspberry Pi or fly.io (`selfhost/one`, `selfhost/fly/deploy.mjs`): a sealed copy every quarter of an hour
  that keeps only what changed, and a lost machine goes on from the copies on another. Not tried yet on the real fly.io.
- Whoever comes back after a new version downloads what changed and not everything: 168 KB instead of 1,026 when every file is another (RFC 9842; in
  Chrome, with a certificate that everybody knows). Over a network that loses 1 packet in 100, 1 MB arrives in 1.1 s instead of 3.0 (BBR).
- Calls need one port open, 3478, and not 16,385.
- `docs/audit/VERIFICATION_2026-12-31_SERVIDOR_PROPIO_FLY.md`: what was measured, what was left out and what nobody has tried.
- `selfhost/README.md`, `docs/audit/VERIFICATION_2026-12-31_SERVIDOR_PROPIO.md`. Built from the public images and tried whole on
  GitHub, on both kinds of processor. Not tried yet on a rented server or a real phone.

### The first visit weighs 1.7 KB less on every page (31 December 2026)

- Each page began with a list of the codes of all the pieces of the app, which does not compress. The codes are shorter now. `/connect`, which had gone
  2 bytes over its limit: 144,760 bytes, and the limit is the same.

### Our server is no longer told which chat you have open (30 December 2026)

- To say who is online, the app named the person whose chat was open, every 25 seconds and each time you changed chat. It asks for all your
  contacts at once now, always with the same words, and finds the person on your device. «Online» is there as soon as a chat opens.
- Whoever chooses Nobody in «Last seen and online» is not written down: our server deletes what it had, and the app says nothing more.
- Settings › Privacy › Maximum privacy: every setting that gives something away, with one tap, what each one costs, and a way back.
- Who sees your photo, who sees your info and who can add you to groups can be chosen again. No row of Settings opened them.
- `docs/audit/VERIFICATION_2026-12-30_PRESENCIA_SIN_NOMBRAR.md`. The plan: `docs/plan/PROMPT_PRIVACIDAD_TOTAL_2026-12-30.md`. Not tried on real phones yet.

### The wallet window does not get in the way of the private wallet (31 December 2026)

- On a phone, opening the private wallet could bring «Ledger Chat needs to connect to your wallet» on top, and nothing closed it: neither X,
  nor Cancel, nor Sign. It came to people who were signed in already, for instance with their wallet on another network than that day.
- A signature is asked for only on the sign-in page. Anywhere else a wallet is connected to pay, and it neither opens a session nor ends one:
  until now, a wallet that disconnected could sign its owner out of Ledger Chat.
- X and Cancel close the window at once, also when the wallet does not answer, and the sign-in goes back to its first screen.
- The Stripe webhook takes nothing while its secret is empty.
- Three routes of earlier products are gone: one offered an airdrop that does not exist.
- `docs/audit/VERIFICATION_2026-12-31_VENTANA_DE_FIRMA.md`. Not tried on a real phone yet.

### With Ledger Chat closed, a call rings until it is over (30 December 2026)

- The relay runs the version of `main` and wakes devices since 18:48 UTC of that day. It had stood on the one of 25 December: Railway looked
  at a repository that has no relay in it, and nobody was told. Now it is asked every two hours, with the site.
- A call sounds again until somebody picks up. If they hang up it goes quiet, and says «Missed call»; if it was picked up on another device, so it says.
- «Answer» and «Decline» on the alert. Declining opens nothing, and whoever calls sees it.
- The alert says who writes or calls, if you let the alerts show the name. Your own device writes it: the relay does not know.
- A phone that was off hears of the call it missed. The caller waits 60 seconds, and not 45.
- When a group call begins, whoever has the app closed gets one alert.
- An alert that our relay, Google or Apple did not take is asked for again, and what they answer is counted, of nobody.
- Settings › Notifications › «Will it ring?»: a real alert on your phone, in ten seconds, and where it stopped if it does not come.
- iPhone: the steps to add Ledger Chat to the Home Screen are the ones of iOS 26, they say that you sign in there once, and a card asks for the
  alerts with a tap, which is the only way an iPhone asks. In the app, the ring is heard from the first touch on, and if it cannot be, the system's sounds.
- Android 1.2.0 (not signed): a call that arrives with the app closed rings with the ring of the phone, over the locked screen.
- `docs/audit/VERIFICATION_2026-12-30_SUENA_CERRADO.md`. Not tried on real phones yet.

### Photos and files from other apps (30 December 2026)

- Share a photo, a video or a file from another app to Ledger Chat, up to ten at once: open the chat and press «Send here». They wait on the
  device, never on our server, and go encrypted like any file picked in the chat.
- Android 1.1.2 (not on Google Play yet): it takes them, and says that it is the app of the whole site, for the alerts to carry its name.
- `docs/audit/VERIFICATION_2026-12-30_COMPARTIR_ARCHIVOS.md`. Not tried on real phones yet.

### Alerts with Ledger Chat closed (30 December 2026)

- A message and a call say so with the app closed, from people you have written to. Whoever writes wakes your device through our relay, which
  does not learn who wrote, to which account or what (`docs/runbooks/avisos-app-cerrada.md`).
- Settings says that alerts arrive with the app closed only when they do.
- A photo, a voice note, a reply or a sticker in a chat that is not open brings its alert too.
- `docs/protocol/WAKE_SPEC.md`. Not tried on real phones yet.

### Fee Juice and DAI on their way are never lost sight of (30 December 2026)

- AZTEC sent to Fee Juice is written down before the wallet is asked, and shown until it can pay a fee. A page closed before Ethereum
  confirmed it forgot it, and Fee Juice cannot be sent back.
- A deposit that was used on another device is no longer offered. Every payment failed on it.
- Two deposits with the same secret no longer hide each other, and there is always a next one after fifteen.
- The page where a contact pays your fees shows what they already sent, so nobody pays twice.
- Signing out keeps what is on its way: Fee Juice, Oxide, gifts whose message has not gone out, and your payment limits. No secret stays.
- Adding money, Fee Juice and Oxide now share one piece of code for deposits (`lib/aztec/deposits`): what is repaired in one is repaired in all.
- For some hours of that day Fee Juice could not be added: a wrong check, merged before it was finished, stopped it before the AZTEC left.
- `docs/audit/VERIFICATION_2026-12-30_DEPOSITOS_EN_CAMINO.md`. Not tried with a real deposit yet.

### On Android, messages say that they have arrived (30 December 2026)

- A message of a chat that is not open brings its alert, and its line goes up in the list at once. Chrome on Android refused the alert, and
  what came after it did not run.
- Tapping an alert opens its chat, and reading the chat takes its alerts away. In the status bar it shows the logo; it was a white square.
- The screen that turns Nearby on no longer stays on top, unseen, after the phone turns (Android 1.1.1, not on Google Play yet).
- `docs/audit/VERIFICATION_2026-12-30_ANDROID.md`. With Ledger Chat closed no alert arrives yet. Not tried on real phones yet.

### Adding money goes on when an Ethereum server refuses (30 December 2026)

- Before every deposit the earlier ones are looked for on Ethereum. The server that was asked refused 7 of every 100 questions, and one
  refusal stopped the deposit. Now three others are asked. The same for Fee Juice and Oxide deposits.
- They are asked for everybody's deposits, so they do not learn whose are looked for. One that lost those blocks is not believed.
- The first look takes 1 second. It took 12: it no longer reads blocks in which nobody made a deposit.
- `docs/audit/VERIFICATION_2026-12-30_BUSCAR_DEPOSITOS.md`. Not tried with a real deposit yet.

### One logo, and screens that look finished (30 December 2026)

- The QR codes carry the current logo. They still had the world map of the former name, on the screen and in the picture that is saved.
- The white of the code no longer comes out of the corners of its frame. It has round corners of its own, in every place.
- Settings fills the window on a computer, as the chat does. It was drawn as a floating card against the edges.
- Every drop-down has its arrow again. The one for the language looked like a label on every page.
- With the phone held sideways the sticker tray shows stickers. Its note took all the room.
- On a phone, the tables of Security and Trust, the figures of Protocol and the one-page brief are in your language, not half in English.
- Russian no longer leaves the screen on small phones, in the brief, Security and the closed alpha.
- `docs/audit/VERIFICATION_2026-12-30_LOGO_Y_VISIBILIDAD.md`. Not tried on real phones yet.

### The chat sounds soft (30 December 2026)

- «Keyboard sound» is a short, soft touch, different for letters, delete and space. It was a shrill beep, also on Ctrl+C and the arrows.
- On iPhone and iPad only their own keyboard is heard. The beep played on top of it.
- Sending, receiving, reacting, a message in another chat and recording a voice message each have a sound. «Message sound» turns them off.
- Photos, replies, stickers and voice messages no longer arrive in silence.
- All the sounds are ours, made on the device. `docs/audit/VERIFICATION_2026-12-30_SONIDOS_DEL_CHAT.md`. Not tried on real phones yet.

### Adding money, when two things go wrong at once (30 December 2026)

- Signing out no longer forgets the deposits that are on their way, and a device with no space left can still do the last step.
- What the screen says after a press is brought into view. On a phone it was below the edge, and it looked as if nothing happened.
- A deposit that was cancelled in the wallet, refused, or not made in the end says so, and another one can be made.
- Opening the screen shows the deposits of this device at once. Looking on Ethereum for the rest goes on from where it was: it began again
  every time, and with a slow connection it never ended.
- An Ethereum wallet, an Ethereum server or an Aztec node that does not answer no longer keeps the screen waiting without end.
- «Not available in your country», «verify your document» and an amount that cannot be read are said as what they are.
- Next to nothing sent by somebody else to this account no longer closes the form.
- No real deposit has been made yet. `docs/audit/VERIFICATION_2026-12-30_ANADIR_DINERO_SEGUNDA_PASADA.md`.

### What disappears counts from when it is read, and a secret chat is for both (30 December 2026)

- The time of a disappearing message starts when the other person has it on the screen, not when it is sent. Whoever opened a secret chat
  20 seconds later never saw it. Your own copy goes that long after you send it, and one read on your phone goes from your computer too.
- Either person turns the secret chat on or off, and it is so for both; the app of the other one says so. In a group it is still each one's own.
- In a secret chat photos, voice messages and stickers disappear too. Before, only text did.
- With a timer in the chat and another in the message, the other person no longer reads «__BURN_10__::» before the text.
- Whoever has an older version open does not know that the chat is secret until they reload it. Not tried on real phones yet.

### Only a device that holds the account says which ones are yours (30 December 2026)

- A computer linked from the phone no longer asks «Is this new device yours?». It had no passkey to ask for, so a tap was enough. The phone asks.
- Signing in with a passkey or a wallet ends the link that computer had. One that had run out without signing out made the app go on
  as a linked computer, and with the account of before.
- The address to write to is on the page for whoever has no JavaScript too, also in child safety and in deleting the account.
- `docs/audit/VERIFICATION_2026-12-30_SOLO_QUIEN_TIENE_LA_CUENTA.md`.

### «Is this new device yours?» answers at once (30 December 2026)

- «Yes, it is mine» no longer waits until every chat has been told, which never ended when one of them did not answer. The chats are
  told behind, and whoever is left is told the next time the app opens.
- «It is not mine» removes the device first. If it could not be removed, the question comes back the next time the app opens.
- With two new devices, each question says which one it is, the second waits a moment, and a removal that failed is never tried on the other.
- One answer no longer makes the app read your devices once per chat, and a moment without network no longer closes the question.
- The question shows over Settings on a phone. It was behind it, and held back «Send your chat history to your other device?».
- «Decline» on a computer, and «Not me» on a new device, are respected also while the passkey is being asked for.
- `docs/audit/VERIFICATION_2026-12-30_DISPOSITIVO_NUEVO.md`. Not tried on real phones yet.

### Adding money is on (30 December 2026)

- Members of the closed beta can add money to the private wallet from Revolut or an exchange, up to 100 cUSDC. By order of the operator.
- **No real deposit has been made yet.** cUSDC on Aztec relies on the BN254 curve, which the Ethereum Foundation advised on 6 December to
  treat as insecure (`/docs/bn254`).
- The preflight asks two things more, read-only: whether the app's own Ethereum server gives old deposits, without which nobody could make
  one, and whether the app that people have says "on".

### Adding money, when something goes wrong (30 December 2026)

- Still **off by default**, and no real deposit has been made.
- A deposit could disappear from the screen a day later, if Aztec did not answer and the Ethereum server had forgotten its logs. No answer
  is no longer read as a no, and one that was given up comes back when it appears.
- Three errors after sending could read as «nothing was sent». Now nothing says so once the wallet may have sent it.
- A wallet that never answers no longer holds the screen: it stops waiting, says what to look at, and finds the deposit on Ethereum.
- A closed button says why and opens by itself. A new fee is shown when Shield changes it. A list that cannot be read can be made again.
- The connection, the clock of the device, two tabs, a change of account and a full disk: each one has its test. In one of them every
  question of a deposit fails in turn, 105 cases; the code before broke a rule in 60 of 102.
- `docs/plan/PROMPT_ANADIR_DINERO.md` and `docs/audit/VERIFICATION_2026-12-30_ANADIR_DINERO_FALLOS.md`, with what is not verified.

### Adding money to the private wallet, from Revolut or an exchange (30 December 2026)

- New screen, **off by default**: your Ethereum address and its QR code, the money noticed when it arrives, and one button that turns
  USDC into cUSDC in the private balance, through Shield (human.tech). Ledger Chat never holds the money and charges nothing.
- Both contracts, the fee and the message to Aztec are checked before anything is signed. The approval is for the exact amount.
- `POST /api/beta/add-money` passes four fixed questions on to Shield's service, which browsers cannot ask from another site. It keeps nothing.
- A deposit is found again from the wallet alone, on any device. The last step can be done later.
- At most 100 cUSDC through this route, and only for members of the closed beta. Nothing in `CUSDC_GATES` changes.
- `docs/payments/ADD_MONEY.md` and `docs/audit/VERIFICATION_2026-12-30_ANADIR_DINERO.md`. No real deposit has been made yet.

### One name for each person, and requests that do what they say (29 December 2026)

- Whoever accepted a request could read «You're now connected with Ledger User!», also when that person had written their name in
  Settings. «Ledger User» is nobody's name, and it is no longer shown or saved anywhere. With no name, the @username; with none, the wallet.
- One rule for names in requests, notices, the list of chats, communities, stories and the search. A name changed in Settings reaches all of them.
- The name you give a contact is yours: nothing replaces it, not searching for them, not accepting them, not their new name.
- Your name no longer goes back to the old one by itself. It did after several failed saves, when another device had an old copy, and when
  a new device could not read your settings. With no connection it is kept and sent later, as the app already said.
- Requests: two quick taps are one answer; if you both add each other you are connected; one already declined on another device does not say
  «connected»; and a list that could not be read says so instead of «No pending requests».
- When a username is taken, the sign-up says it in that step. It used to lose the name and the photo without a word.
- `docs/audit/VERIFICATION_2026-12-29_NOMBRES_Y_SOLICITUDES.md`. Not tried on real phones yet.

### The repository, ready for somebody from outside to read (29 December 2026)

- No GPL package is left, and CI stops at any licence that nobody has read. The MetaMask SDK, for non-commercial use, no longer reaches the app.
- A build with a type or a lint error does not finish, in CI or in the image.
- Saving a profile for the first time without a username no longer loses the settings.
- Four API routes that asked the database for tables and columns that do not exist answer 410.
- The code of earlier products is gone, with the tests that only tested it. Tests that load nothing of the app are in `test/models` and say so.
- `docs/REVIEWERS.md`, `CONTRIBUTING.md` and `docs/TESTING.md` are written again: every path and command in them exists.
- Each server key does one job: the PIN code, the invites of a community and the letters no longer borrow another one, and the builds of
  GitHub use no real key. Invites signed by the server, which nothing made, are not accepted.
- `scripts/ops/secrets.mjs` looks at the keys of production without showing them, and changes those that can change
  (`docs/runbooks/secrets.md`).
- What is still missing is in `docs/audit/VERIFICATION_2026-12-29.md` and `docs/audit/ORIGEN_DE_MEDIOS_2026-12-29.md`.

### Guess me: five picks a day (28 December 2026)

- Pick five things and see who can guess them. The five questions are the same for everybody and change every day. In Spanish, «Adivíname».
- In the list of chats, under Private Notes, for each day; in the + of every chat and as `/guess`, to send yours; and as a card in the
  conversation, where it is played without leaving it. The line of the list can be taken off.
- `/guess` is the same with no account, for whoever comes from a link, with a post for X, a picture, a QR code or the phone in hand. It opens
  with no internet once it has been opened with it.
- The message is its link and nothing else: an app that does not have the game yet shows a link that works, and one pasted from X is a card.
- The picks are inside the link, covered but not encrypted, and the page says so. Who guesses whom stays on the device.
- In five languages. Tried in a browser with two people (`scripts/ui/guess-me.mjs`); not on real phones yet
  (`docs/audit/VERIFICATION_2026-12-28_ADIVINAME.md`).

### Whoever joins an encrypted community writes at once (28 December 2026)

- Only a device already inside an encrypted channel can let another one in. With nobody inside open, whoever joined could write
  nothing until somebody opened Ledger Chat. Now their posts go out in seconds, end-to-end encrypted, through a group of their own
  with every member of the community, and everybody reads them in the channel, in their place. Earlier posts still arrive when a
  device that is inside opens the app.
- Writing as soon as you came in, before the app had looked for the channel, gave a long error in red and nothing sent the post
  again. It waits a moment and goes out by itself.
- «Your other device answered» could be the same device answering itself. It no longer does.
- When a channel is recreated, what was waiting to be sent goes on to the new one.
- In a group, a message said to be «not sent» that went out later was read by everybody but whoever wrote it. They see it now.
- Tried with the real SDK in a browser and several people (`scripts/xmtp/community-door.mjs`); not on real phones yet
  (`docs/audit/VERIFICATION_2026-12-28_COMUNIDADES_PUERTA.md`).

### Every page downloads less style (28 December 2026)

- 985 lines of the global styles were for parts of an earlier product that no longer exist (a forum, chat themes, glows). Nothing
  used them and every page downloaded them: 2 KB less, compressed.
- In the picture of a payment, there is room between the token and the amount.
- The look of the landing no longer depends on which style file the browser gets first. A test looks for it.

### A landing that shows both sides of a conversation (28 December 2026)

- One switch turns the whole page from what the people talking see to what everyone else does, and under each part is written what is
  seen from outside. It works without a script. Then the page says it of the networks, of our own server and of whoever carries a call.
- It shows what it did not: voice notes, polls, group calls with a shared screen, and what it is like for a team. The iPhone Duo, the
  iPhone 18 Pro and the hands stay. The sign-up with ZKPassport is told whole in «How it works».
- A new page, `/everything`: each thing that Ledger Chat does, with its state today, where it works and the file that shows it. What
  has not been proved on real phones, such as the direct link and the messages by Bluetooth, says so.
- The Dynamic Island on every phone is that of iPhone 18 Pro: black, narrower, with a small blue lens. It was grey, with a wide camera.
- In five languages. A phone in another language than English downloads some 35 KB less, compressed: texts that the page already had.

### The public pages say what the app does today (28 December 2026)

- The help and the whitepaper still told of a way for messages through our server, readable by us. It was closed on 29 October
  2026: no message has gone through our server since. The pages say so, and that messages of before that day may still be there.
- They also spoke of voice rooms, which do not exist, of files of 20 MB (it is 32 GB) and of group calls that «are not available».
- An old invite to a group call tells where a group call is started now.
- The timer of a chat counts from when a message is sent. Four texts said that it counted from when it was read.
- A test holds each of these sentences against the code.

### A group call is not cut by another tab or another page (28 December 2026)

- Opening Ledger Chat in another tab of the same browser took you out of the group call of the first one. Now the call stays, as
  one between two already did, and the other tab says that Ledger Chat is open elsewhere.
- Going to another page of the app closed the group call. Now it goes on, with a bar to come back to it.
- The server's log says whether group calls go through Cloudflare, or what is wrong with its two keys.

### «Is this new device yours?» closes when it is answered (28 December 2026)

- The question stayed on the screen after «Done» until every chat had been read again, over a second sheet about the same computer.
  It leaves with the answer, there is one sheet at a time, and a moment between them so that a double tap does not answer the second.
- «Not now» in both, and a sheet can be pulled down by its bar.
- If a device that is not yours could not be removed, the question stays to try again. Before, it went away with the device still in the account.

### Group calls through a server, closed by the app (28 December 2026)

- Each person sends their voice and picture once, however many they are, through Cloudflare Realtime SFU. In the laboratory, three
  people see each other in 720 lines at 30 pictures a second with 2 Mbps up each. Off until the operator sets its two keys.
- The app closes every piece of sound and picture before it leaves: neither Cloudflare nor our server can open them. Who comes in
  cannot open what was said before, and who goes cannot open what is said after. No external review yet.
- Your camera goes on while you share your screen.
- Each picture is asked for in the size it is drawn, and a size that nobody shows is not made.
- Going from one network to another, the others hear you again in some 2 s (5 s one with one).
- With somebody who has an older app, or a browser that cannot do it, it is one with one as before, in the same call.
- Measured in a laboratory with a server that speaks as Cloudflare does; Cloudflare itself and real phones are not verified yet
  (`docs/audit/VERIFICATION_2026-12-28_LLAMADA_DE_GRUPO_CLOUDFLARE.md`).

### Direct link: two devices with no internet, in the browser (28 December 2026)

- `/direct`: messages, voice and video between two devices of the same Wi-Fi, also one with no internet. In Safari on an iPhone, in
  Chrome on Android and on a computer. Each one reads the code on the other's screen, and no server takes part.
- It opens with no network once it has been opened with one. Nothing is kept when it is closed.
- It comes back by itself after a phone is locked or somebody goes out of reach, with what was written meanwhile. An incoming call rings.
- It is in Settings, and in the chat when there is no internet. The chat keeps the page ready, not on mobile data.
- What was left to say to one device is not sent to another one connected later. The description of a call is taken only from the
  device whose code was read, and it cannot name other addresses.
- The offline notice does not cover the buttons of `/direct` and `/nearby`.
- Two devices that are not on the same Wi-Fi are told so. The screen went on asking for a code that had been read.
- Not tried on real phones yet. How it works and what it does not do: `docs/protocol/DIRECT_SPEC.md`.

### Group calls: shared screens, and pictures that fit (28 December 2026)

- Share your screen in a group call from a computer, and from an iPhone or iPad with iOS 27. It is shown whole and large,
  with full screen, and the camera comes back by itself afterwards. The button is also there now in calls between two on
  an iPhone. Chrome on Android gives pages no way to do it.
- What each person sends is shared out by how many people there are, and a picture nobody looks at is not sent. With six
  people on the laboratory's machine the voice that had to be invented went from 10 % to 0 %.
- Going from Wi-Fi to mobile data in a group call: the voice is back in some 5 s, not 20.
- Joining no longer waits for an address of the relay that does not answer, as in many hotels and offices: 1 s, not 8.5.
- On a weak network only your own picture gives way; your voice and the others' pictures go on.
- A headset that runs out no longer leaves you mute: the next microphone takes its place. On a computer you choose where
  the sound comes out.
- Measured in a laboratory; real phones are not verified yet (`docs/audit/VERIFICATION_2026-12-28_LLAMADA_DE_GRUPO.md`).

### Messages with no internet (28 December 2026)

- In the Android app from version 1.1.0, off until the person turns it on: with no Wi-Fi and no data, a message goes by Bluetooth to a contact who
  is close, or from phone to phone until it reaches them, for up to three days. It is written in the same chat, and in its own screen (`/nearby`), which
  opens with no network.
- The phones that carry a message cannot open it, and neither can we. Both people turn it on for each other once, with internet.
- When there is internet again the message also goes the usual way. On the other side it is one message, not two.
- How it works and what it does not protect from: `docs/protocol/NEARBY_SPEC.md`. No external review, and not tried on real phones yet
  (`docs/audit/VERIFICATION_2026-12-28_CERCA.md`).

### Calls on a weak signal, and calls that never connected (27 December 2026)

- At the edge of coverage the voice goes in fewer and longer packets: it takes less of the road and arrives sooner.
  Measured before and after in five simulated networks: `docs/audit/VERIFICATION_2026-12-26_LLAMADAS_VOZ_Y_RED.md`.
- After losing the network a call first looks for another path on the connection it has.
- A call placed or answered from a phone that had slept could stay on "Calling" or "Connecting" for good: its connection
  to the signalling server looked open and was dead. It is checked now, and made again.
- A voice that stops arriving on a connection that works comes back by itself.
- The notice of missed calls no longer covers the call button of the same chat.

### Liquid glass on every control (26 December 2026)

- Buttons, chips, fields, tab bars and switches are drawn as glass that bends the light, swells under the finger and springs
  back, with the MIT kit by bilalgursen. Sheets, menus and what lies over a video keep the glass of the browser, which
  follows what moves behind it. How it works: `docs/design/LIQUID_GLASS.md`.
- It adjusts to the device and leaves the frames of a scroll and of an opening sheet alone. "Less glass", in Settings ›
  Accessibility, turns it off. Measured in a laboratory; real phones are not verified yet
  (`docs/audit/VERIFICATION_2026-12-26_LIQUID_GLASS.md`).
- The close button of the photo viewer can be seen: it was ink on ink.
- Safari and iPhones keep the glass they had (27 December): there the new one could hold the page for seconds, and a computer
  waited for ever for its phone. On any other device where its start is slow it goes by itself.

### A new device no longer waits for ever (25 December 2026)

- Since 1 December the first step of a phone or computer added to an account did not end: it asked the message SDK about
  each contact with a value it does not answer. What comes after (adding the person's other devices to each chat, asking
  them for the earlier messages) could wait for ever. That step is gone: tested with the real SDK, every chat opens by
  itself, also with the phone closed (`scripts/xmtp/new-device.mjs`).
- A message received while the app was closed is announced even when a hidden signal between devices came after it.

### The app closed while it was saving a message (25 December 2026)

- If the phone closed the app in the middle of writing a message, the chats could refuse to open on that device from
  then on ("database disk image is malformed"), although every message was still there. The half-written change is now
  undone before the message engine starts, as SQLite does it everywhere else. A device that was already in that state
  opens again. If the device cannot finish it, for lack of space, the chats wait and the app says why. How it was found and tested: `docs/sync/HOW_SYNC_WORKS.md`, section 11.

## [0.126.0] - 2026-12-25 (never tagged)

### One version (25 December 2026)

- `package.json`, the tag, this file and the notes of a release carry one number, and a test holds them together. How it
  works, and what the earlier tags are: `docs/RELEASES.md`.
- A tag prepares a draft release with its checksums and signed provenance.

### The front page of the repository (25 December 2026)

- README rewritten: a cover for light and dark, the screens of the app, how it grows and what is not measured yet, what
  is private and what is not, and what comes next. It no longer says that a transfer hides who paid: the account that
  pays the fee is public, and today it is the payer's own.
- Its pictures are drawn from sources in `assets/readme` by `scripts/ui/readme-images.mjs`.
- The independence notice says "open source" without a hyphen on the site, `SECURITY.md` and the four translations.
- `NOTICE` no longer names an image that was deleted.

### Keys that travel between your devices (24 December 2026)

- Adding a device and linking a computer agree their key with X-Wing (ML-KEM-768 and X25519) and P-256 together. Both
  devices need the current version: an older page is asked to reload.
- Built and switched off: checking the signature of a passport or identity card on our own server, and a second,
  post-quantum signature to sign in. Nothing changes until the operator turns them on.

### Replies, story views, calls on a weak signal, locked communities (24 December 2026)

- A reply written in the composer carried its quote twice and showed its internal text. It goes out once, messages
  already sent read clean, and a quoted reply in a disappearing chat disappears again.
- "Viewed by" shows the same name as "Replies".
- Calls: a slow answer from the relay no longer sends a phone to another signalling server than the person it calls;
  after a real outage it goes back to the relay by itself. A lost socket keeps the id people dial. 40 s to connect, not 20 s.
- Encrypted communities: the owner and admins are told when no open device can let people in, and can recreate the
  channel after 45 s, not 2 minutes.

### The brand, the documents and the name (23 December 2026)

- Design: paper, ink and one lime over the app, the site, `/docs` and the emails, after the published
  design system of Aztec Network. Martel, Geist and Geist Mono are served from `app/fonts`. Rules in
  `docs/design/BRAND.md`; tools in `scripts/brand` (`npm run check:brand`, in CI). Aztec's logo was
  off in the first pass.
- Aztec's wordmark is on, by the operator's decision of 23 December (D-1 closed): landing, footers, sign-in, private
  wallet, Settings and the social card. One component draws it with the rules Aztec publishes. The screens that link a
  phone show Ledger Chat's own logo instead of the map of Ledger Chat.
- Second pass, with a crawler that reads what the browser paints (`scripts/ui/brand-audit.mjs`): calls, the
  island, the wallet, emails, notices, errors and offline; one red and one amber; gold only for verified
  people; the folding phone, its film and the published screens show the app as it is. The last block of
  the landing and the keys of the island could not be read since the first pass, and can be now. The logo
  is not touched, and a test keeps it so. Evidence: `VERIFICATION_2026-12-23_BRAND_2.md`.
- The stylesheets of the whole app are minified: the build replaced Next's list of minimizers with the one for scripts,
  and the one for CSS was lost with it. The landing sends and does less on a phone (language select, masks, hero picture, frames
  of the folding phone, scroll), and the frames of the folding phone are decoded in a worker. Evidence and what is still over budget: `VERIFICATION_2026-12-23_PORTADA.md`.
- Chat: "the same passport", for "is it still the same person?". A person links their passport to a device with ZKPassport
  (nothing disclosed but a live face and the device); on a new device they prove it again, and each contact's phone checks
  both proofs itself, without our server, and recognises them at once. `docs/design/SAME_PERSON.md` §2.1.
- Chat: "is it still the same person?". A contact's new device is not confirmed until a device you knew says so (signed, and
  checked on your phone), two people you both know check it, or they pass the same document as before. Until then the chat
  says so, and paying from it asks you to check first. Your own devices ask whether a new one is yours.
  `docs/design/SAME_PERSON.md`; off with `NEXT_PUBLIC_SAME_PERSON=off`.
- Dependencies: `npm audit` goes from 26 advisories to none. RainbowKit, which nothing imported, is gone, and an AGPL package
  with it; `koa`, under Aztec's packages, is 3.3.1. Evidence: `VERIFICATION_2026-12-23_DEPENDENCIAS.md`.
- Laboratory: blind mailboxes, at `/lab` (not linked from the application, not indexed). Two servers, neither of which can tell
  which box a phone reads, with traffic that is the same talking or silent; both servers and eight phones run inside the page,
  and between two phones when two servers are given (`npm run blind:server`). Not connected to the chats, not reviewed from
  outside, and useless as privacy until another organisation runs the second server. What it does, what it does not and our own
  attack (`npm run blind:attack`): `docs/research/BLIND_MAILBOXES.md`.
- Chat: themes Lime and Ink, wallpapers Cipher, Cipher on lime and Cipher on ink.
- Documents: README, STATUS, START_HERE, TRUST, the Aztec listing pack, `llms.txt` and the
  post-quantum page say what is true on this date.
- The operator's name is only where the law or a checksum needs it, and CI checks it.
- The content policy no longer allows Google Fonts: nothing used it.

### Gifts, communities, agents and Overlap (21 to 23 December 2026)

- What a person sees is in `lib/docs/pages/changelog.ts` (`/docs/changelog`); the evidence is in
  `docs/audit/VERIFICATION_2026-12-22.md`, `VERIFICATION_2026-12-22_GIFTS.md` and
  `VERIFICATION_2026-12-23_FREE_GIFTS.md`.

### iPhone Duo: no double phone while scrolling, smoother on every device (9 December 2026)

- The fold shows one render at a time, the nearest to the angle, instead of a blend of two: while
  frames were still arriving, two renders up to nine degrees apart were blended and the phone
  showed twice. The still picture gives way to the canvas at once instead of fading into it.
- The canvas is drawn only when the render changes; frames are fetched six at a time (three on a
  slow link) and decoded at the size the stage shows them, and iOS and small devices keep half the
  decoded frames (lib/landing/duoFold.ts: nearestFrame, decodeScale, memoryCap, fetchLanes).

### The iPhone Duo film, two minutes with an original score (9 December 2026)

- Landing: the two-minute film under the iPhone Duo section now has sound, an original score cut to
  its sections (scripts/landing/duo-film/score.py, no third-party audio); the video stream is
  unchanged. The caption and its es, de, ru and zh translations say it has music. Still
  `preload="none"`.

### Beta gate on /chat, Payments history, cUSDC wording, sharper landing photos (23 November 2026)

- While the closed beta is on, /chat opens only for members: a signed pass cookie (lib/beta/pass.ts)
  set by the beta status and redeem routes, checked by the middleware against the session wallet.
  Signed out goes to /connect; signed in without a pass goes to /beta.
- Settings > Payments: Transaction history lists the private wallet's own activity and exports it
  as CSV; the test token is no longer listed on Aztec Alpha and the texts name cUSDC.
- /beta: the capacity pill stays on one line ("99 of 100 left").
- Landing: the low-resolution wall photo is no longer used; screens sit in the high-resolution
  photos, alternating; the file screen no longer squeezes its text.

### Sign-in without loops, and a new /beta (23 November 2026)

- The middleware no longer rejects sessions issued before a fixed epoch: it disagreed with every
  other session check, so /connect and the app sent people back and forth.
- After sign-in (`lib/beta/landing.ts`): an explicit return path wins; a beta member goes to /chat,
  someone who can still join goes to /beta, otherwise the chat opens. One extra status read covers a
  phone whose session cookie is not readable yet after returning from the wallet.
- /beta redesigned: one card with a three-step progress, a live capacity pill, a four-block code
  input with paste anywhere, a custom notice checkbox and an "Access granted" screen. Members who
  open /beta go straight to the chat.

### Payments hardening, cUSDC for everyone behind a switch, private wallet polish (22 November 2026)

- A payment request is paid for the person who asked only when their own wallet finds a settled
  receive of that transaction, token and amount; a chat message alone never marks it paid.
- Beta mutations accept JSON only. Escrows and streams refuse cUSDC while their contracts have no
  external audit. A direct payment on Alpha never exceeds 100 tokens, whatever the cap.
- `cusdcPublic.enabled` (off) replaces the test token with cUSDC for everyone once the contract is confirmed,
  the slot and its cap are configured. CUSDC_GATES are unchanged.
- Private wallet: a clearer "How it works" card, the open card first, and no dashes in its texts.

### Closed cUSDC beta: 100 invitation codes, the /beta gate and payment checks (22 November 2026)

- `scripts/beta/generate-100-codes.mjs`: generates at most 100 codes, stores only their HMAC and
  writes the operator's table to `docs/beta/100_BETA_INVITE_CODES.md` (gitignored). Codes start
  unassigned; `cusdc-invites.mjs assign` records one person's sanctions and age checks, and
  redemption refuses a code without them. `cusdc-invites.mjs export-table` prints "X / 100 redeemed".
- `/beta`: one step at a time (wallet, four-block code, notice, "Unlock cUSDC Beta"), with the live
  capacity, a message for every answer, and cUSDC listed at the next wallet refresh after joining.
- Private payment form: a cUSDC payment stops before the proof when the recipient is not in the beta
  (`/api/beta/cusdc/member`) or the amount is above the private balance. A request whose payment
  failed opens again. Rate limits from the Aztec network have their own message.
- Settings > Payments opens with "What works today": public tips, private test-token payments on Aztec
  Alpha, and the closed cUSDC beta with the person's own state.
- `docs/beta/CUSDC_BETA.md`: generating and assigning codes, the gate, the payment flow, the first
  real transfer between two beta wallets, limitations and external dependencies.

### Closed cUSDC beta: tester guide and real-network session (22 November 2026)

- `docs/beta/TESTER_GUIDE.md`: how a tester joins, the missions to try, what to report and what to
  do when something goes wrong. Not legal terms.
- `docs/chat/G6_SESSION_CHECKLIST.md`: a closed cUSDC beta section (B1 to B8) for the operator's
  two-account session on the Alpha network: join, request, pay, notice, cap, exits-only, revoke.

### Closed cUSDC beta: closing check (22 November 2026)

- The read-only mainnet preflight also reports `checkTokenInstance` for planned tokens, the check the
  wallet runs on Alpha before it uses a token. `verifiedOnChain` for cUSDC needs it ok, or the
  wallet would never load cUSDC and the beta could not work.
- `test/unit/beta/cusdc-beta-closure.test.ts` checks that every piece holds together: the switch off
  for 100, the nine gates unmet, the on-chain confirmation and the cap required, exits-only before
  the beta check, the build check of the cUSDC slot, and every route, page, script and card present.
- `docs/beta/CUSDC_BETA.md` rewritten with what is built, the real state of the nine gates and which
  ones the beta still requires, the operator's steps to switch on, and how to pause or close it.

### Two-session payments test (22 November 2026)

- `scripts/ui/payments-e2e.mjs` and the `Payments e2e` workflow run the payment flow between two
  browser sessions in Chromium: Alice requests 1.5, Bob pays it, both request cards show Paid, Bob's
  card goes from sent to confirmed, Alice's card waits for her wallet and then shows received, and
  Alice gets one notice with the amount. The real chat components run against a simulated wallet
  and network (`components/chat/e2e/PaymentsHarness.tsx`, test builds only); proving on a real
  network stays with the G6 two-account session.

### Notice for incoming payments (22 November 2026)

- When the private wallet finds a new settled incoming payment, the chat shows a notice with the
  amount, and a system notification without it while the app is in the background
  (`components/chat/IncomingPaymentNotifier.tsx`, `lib/payments/incoming.ts`). Each payment is
  announced once; history already on a wallet the first time it is seen is never announced. Do not
  disturb, the private messages toggle and hidden notification content are respected.
- Payment requests are announced like any message, as "Payment request", never their content.

### Payment requests in the chat (22 November 2026)

- "Request a payment" in the attach menu now opens `PaymentRequestComposer`: token, amount, an
  optional note and a validity of 1, 7 or 30 days. It posts an `hl.payment_request` message with no
  address in it. On Alpha a request above the cap per payment, or for a token without a cap, is
  refused before it is sent, since it could never be paid.
- The request shows as a card (`components/chat/PaymentRequestCard.tsx`) with "Pay privately". The
  button opens the private payment form with the token and amount fixed; the payment goes to the
  address verified in this chat, through the same checks as any payment, and names the request it
  pays. The card shows "Paid" once this device has seen that payment, and refuses expired requests.
- The older invoice screen (`ZkInvoiceModal`) still opens existing invoices; new requests use the
  new message.

### Payment card in the chat (22 November 2026)

- A private payment from a conversation now posts a structured `hl.payment` message
  (`lib/payments/payment-message.ts`) instead of a sentence with the transaction hash. The chat
  shows it as a card (`components/chat/PaymentCard.tsx`): the payer sees sending, sent, confirmed
  or failed from their own wallet history; the receiver sees "Payment received" with the amount
  only once their own wallet found a settled transfer with that hash, and a "Check now" button
  until then. The amount is never in the message.
- Payment messages are opaque like agreement messages: sent exactly as built, previewed and
  notified as "Private payment". Older text payments still show as text.

### Closed cUSDC beta: wallet and join page (22 November 2026)

- The wallet lists cUSDC for closed beta members only (`lib/beta/cusdc-beta-client.ts`): every
  refresh asks `/api/beta/cusdc/status` (at most once a minute) and sets send, exits or hidden. No
  answer never grants send and never hides a balance already shown. The public list is unchanged
  and still built through `withoutGatedTokens` (`lib/aztec/wallet/config.ts`).
- Shield, send and a payment out to someone else ask the server again, uncached, before anything is
  proved; exits (to your own public balance) are never asked.
- `scripts/aztec/check-alpha-config.mjs` accepts a `CUSDC` slot only for the cUSDC address in
  `plannedTokens`, with its symbol and decimals, and warns until the preflight confirms it.
- `/beta`: sign in, read the technical beta notice, confirm it and join with an invitation code.

### Closed cUSDC beta: switch and invitations (22 November 2026)

- New switch `cusdcBeta` in `deployments/aztec-mainnet.json`, shipped off (`enabled: false`,
  `maxTesters: 100`, no end date). A separate path from `CUSDC_GATES`, which stay unmet and keep
  hiding cUSDC from everyone else (`lib/beta/cusdc-beta.ts`).
- A wallet sees and sends cUSDC only with the switch on, an end date, the on-chain confirmation of
  the cUSDC contract, a cap per payment, and an active membership with the current notice confirmed.
  A revoked member or a paused beta keeps exits: the balance stays visible and own funds can move.
- Invitations: `CusdcBetaInvite` and `CusdcBetaMember` (additive migration), the alpha's code format
  and HMAC, the same per-person sanctions and age checks (`scripts/beta/cusdc-invites.mjs`), at most
  100 members under a database lock (`/api/beta/cusdc/redeem`, `/api/beta/cusdc/status`).
- `docs/beta/CUSDC_BETA.md`: what the beta requires, the gates deferred by the operator, and the
  switch-on order. The wallet and screens use this in the next pull requests.

### Unused API routes retired (22 November 2026)

- Eight live handlers with no caller in the repository and no known outside caller answer 410 at the
  edge (`lib/security/retiredRoutes.ts`): a duplicate GIF search, prices, news, mempool, the bots
  listing, a forum route, on-chain balances and subscription status. The routes the chat calls stay
  served; `test/unit/security/retired-routes-2026-11-22.test.ts` checks both lists.
- Left to an owner's decision (D-7 in `docs/plan/status-and-phases.md`), because an outside caller
  may use them: the golden ticket routes, the Stripe plan routes and webhook, `/api/geo`, the
  duplicate SIWE session routes, `/api/network/ledger/watch` (scheduled), `/api/v1/*`,
  `/api/notifications/ingest`, and Stripe for Ledger Studio.

### Footer links, build arguments, relay claim (22 November 2026)

- `/protocol`, `/security` and `/status` render again. They were retired on 10 November and rebuilt
  later as public pages, but the old redirect still sent the footer links elsewhere
  (`lib/security/retiredRoutes.ts`).
- The Dockerfile declares every `NEXT_PUBLIC_*` name the Ledger Chat code reads, web push and the
  XMTP environment included. Names that must not reach a build (test harness, static TURN secrets,
  provider URLs that may carry keys, retired code) are listed with their reason, and
  `test/unit/relay/dockerfile-args.test.ts` fails on any new undeclared name.
- Claims register: call set-up runs on Ledger Relay for users; files and notifications through it
  stay in design.

### Ledger Relay reaches the build (22 November 2026)

- The Dockerfile declares `NEXT_PUBLIC_LEDGER_RELAY`, `NEXT_PUBLIC_LEDGER_RELAYS` and
  `NEXT_PUBLIC_LEDGER_RELAY_PIN` as build arguments. Railway passes a variable to a Dockerfile build
  only when it is declared, so until now the relay switch never reached `next build` and calls went
  through the public PeerJS cloud. A test checks that the call variables stay declared.

### Mockup edge, 100-square avatars, Ledger Relay 0.2 (21 November 2026, night)

- Photo mockups: the app is drawn exactly over the display, without growing into the border, and
  the stock screen is covered only well inside its edge. The jagged white outline around the tilted
  phone is gone.
- Contacts without a photo: the wallet glyph is a 10 x 10 mosaic (100 squares, all drawn) instead
  of 5 x 5 (`components/chat/WalletGlyph.tsx`).
- Ledger Relay 0.2: when the relay is switched on, call set-up goes through the organisation's
  relay instead of the public PeerJS cloud (`peerServerOptions`); PeerJS clients can ask the relay
  for an id; shutting down ends open WebSockets; a test connects two clients through a running
  relay.
- Calls fall back to the public PeerJS service when the relay's `/health` does not answer within
  2.5 s, or answers with anything but `{ ok: true }` (`pickPeerServer`).
- Ledger Relay on Railway: the image no longer declares a `VOLUME` (Railway refuses it), and
  `relay/railway.toml` sets the Dockerfile build, `node src/server.mjs` and the `/health` check.
  The README says which repository, root directory and config path the service needs.

### Photo mockups, profile photos, deleted chats and 56 diagrams (21 November 2026, evening)

- Landing: the drawn phone frames are gone. The product is shown on three photographs of a hand
  holding an iPhone (and their mirror images), with the app laid out at the display's size and
  projected onto it with one matrix3d fitted to the display edges; a mask cut from each photo keeps
  the fingers in front of the screen (`components/landing/site/PhotoMockup.tsx`,
  `lib/landing/mockups.ts`, `scripts/landing/mockups.py`). No script runs for it.
- The profile screen on the landing and `/brief` use the app's own QR code (`BrandedQr`).
- Profile photos: the people you chat with now see your photo. One cache serves every avatar,
  asks for many people in one request (`POST /api/user/profiles`), refreshes after five minutes and
  when the tab comes back, and no longer clears a photo when a request fails
  (`lib/chat/peerProfiles.ts`). The older profile screen now publishes the photo it saves, and the
  profile route no longer reports a photo as saved when it was not.
- Delete chat is recorded: the conversation and its messages no longer come back on the next sync,
  and it returns only with a newer message (`lib/chat/cleared-chats.ts`). Synced to your devices.
- The encryption notice is the first item of the conversation and scrolls with it; messages are no
  longer cut off under it in the middle of the chat.
- iPhone Safari: removed a full-screen fixed layer on `<html>` that made Safari paint a white band
  beside its floating toolbar.
- Docs: 56 diagrams in Mermaid syntax, drawn on the server in the house style, on four new pages
  (system, messages files and calls, payments, security), plus five in the guide, which no longer
  shows the old iPhone mockups (`lib/docs/diagram.ts`, `components/docs/v2/Diagram.tsx`).
- Calls: the call's states and the events between them are written down in
  `lib/calls/machine.ts`; the chat checks every state change against it in development.
- `scripts/repro/hash-build.mjs` and `docs/ops/reproducible-builds.md`: compare two builds of one
  commit.

### Landing, second pass; signing, wallet, files and trust (21 November 2026)

- Landing rebuilt product first: a clean sans system, the app's own screens drawn in phone frames
  (profile, chats, call, private payment, large files, disappearing messages), "Why use Ledger
  Chat?", how it protects you, the private payment and zero-knowledge explainers, what our server
  can see, the architecture, organisations (Ledger Relay), open and verifiable, roadmap, questions.
  No monospace labels, no dates, no token names. `/record` drops the token section and names
  transactions plainly; `/brief` drops its date.
- `/security` (cryptography and keys, what each party sees, threat model, limits) and `/trust`
  (assurance, disclosure policy, networks and providers, what we store and why).
  `docs/security/THREAT_MODEL.md`, `SECURITY-CHANGELOG.md`, `security.txt` updated.
- Signing: sign-in and device unlock show what the wallet will sign, field by field, with the exact
  text and a check of the website against the page (`components/auth/SignaturePreview.tsx`).
- Large files up to 32 GB, encrypted on the device in 16 MiB pieces through the existing attachment
  route (`lib/chat/large-file.ts`, `components/chat/LargeFileBubble.tsx`). Needs file storage (R2).
- Private wallet: the balance on a dark card with one violet light, and one row of round actions.
- The plus menu is grouped (Share, Plan, Pay, Privacy); payment items appear only in a chat with a
  person's wallet, and "Seal this note" is disabled until there is a note.
- Calls say "encrypted in transit" (DTLS-SRTP), as the claims register requires.
- `docs/ops/xmtp-network.md`: the Browser SDK in use (5.2.0) is below the documented minimum for
  XMTP's decentralized network (6.0.0), which also needs a Gateway Service and a funded payer wallet.

### Institutional redesign, claims register and Ledger Relay v0 (21 November 2026)

- Landing: one responsive tree for every screen (`components/landing/site`), fourteen named chapters
  from `lib/landing/chapters.ts`, with four client islands (the hero conversation seen from inside and
  outside, the private payment in four steps, the two-balls zero-knowledge example, and the
  architecture diagram with its "Today" and "With Ledger Relay, in design" states). Native scroll, no
  scroll library, transform and opacity only, reduced-motion final states.
- Claims register as data (`lib/landing/claims.ts`): the four status words, evidence paths and
  switches. `test/unit/landing/claims-register.test.ts` fails on a missing evidence path, a Live row
  behind a switch that is off, or a banned word or item on the page.
- `/record` (Ledger Record): deployments and the first private payments, read from
  `deployments/*.json`, with explorer links. `/brief`: a one-page A4 summary with a QR code.
  `/docs/zero-knowledge-history`: the timeline with its primary sources. A designed Open Graph image.
- App: the opening screen is a session panel (lockup, three-part progress rule, a ledger of the real
  steps) instead of a spinning emblem; the boot mark is the same lockup. The chat is a full-bleed
  workspace instead of a floating card, and the empty states are quiet panels without illustrations.
- Ledger Relay v0 (`relay/`, in design, not deployed): TURN REST credentials for coturn,
  PeerJS-compatible signalling, an expiring ciphertext-only blob store, opaque Web Push wake-ups,
  Docker, Compose and Helm. Client in `lib/relay` behind `NEXT_PUBLIC_LEDGER_RELAY` (off): relay
  lists with organisation pinning, signed-list verification and failover; calls take TURN from a
  relay first when the flag is on. Design note: `docs/design/ledger-relay.md`.

### Phone landing, second pass (19 November 2026)

- No slide numbers: each section opens with its eyebrow only.
- Films edge to edge at 4:5, the same size and place in every section, with the poster being the
  loop's first frame. The hero loop is seamless (forward and back) and blends into the hero.
- Flow diagrams in the style of the settlement diagram: the path of a message, of a private payment,
  of a call, the layers, usernames and the roadmap. All their words come from `lib/landing/content.ts`.
- Skipped sections get an intrinsic height only (`contain-intrinsic-height`). The previous
  `contain-intrinsic-size: auto <n>px` set an intrinsic width too.
- `Vary` for `/` is set in `next.config.js`, because Next replaced the middleware's.

### Phone landing: a separate tree for iOS and Android (19 November 2026)

- `/` now decides on the server, from the user agent or `Sec-CH-UA-Mobile` (`lib/landing/device.ts`),
  whether to serve the phone tree (`components/landing/mobile`) or the immersive landing.
  - Tablets and desktops keep the immersive landing, unchanged.
  - `Vary` and `Accept-CH` are set for `/` only.
- The phone tree:
  - Content: the same fifteen sections in the same order, all copy from `lib/landing/content.ts`.
  - Rendering: a Server Component in normal flow, with two client islands. One reveals sections
    (IntersectionObserver, used once per section); the other handles copy buttons and the live numbers.
  - Images: AVIF and WebP made from the existing posters.
  - Video: two short muted loops that play only while on screen.
  - What it leaves out: no per-frame JavaScript, no pinned scenes, no scrubbed video, no globe or 3D
    phone, and none of the app's fixed layers or providers.
- Docs: `docs/LANDING.md`.
- CI:
  - `scripts/ui/landing-webkit.mjs` adds the tree split and frame checks: long animation frames, rAF
    p95, layout shifts, passive listeners and traced layout work, on a Pixel 7 at 4x CPU and an iPhone 15.
  - `scripts/ui/mobile-budget.mjs` enforces the budgets.
  - `lighthouserc.mobile.json` adds a mobile Lighthouse run with a Performance score of at least 95.

### Mature protocol, packages 0-10 (19 November 2026)

- Landing: `/?debug=scroll` overlay; the browser test now checks pixels, real touch flicks (Android) and the browser bars (iPhone). Phones pass.
- `/api/health` reports the running commit and whether the database has every migration of the build.
- Wallet payment events (attempted, sent, mined, unconfirmed, failed with a reason) and a daily purge cron; the signed-terms procedure; an invitation rehearsal against a throwaway Postgres; a 10-line first-code checklist.
- Wave 1 classes tied to the committed artifacts by a test; two new TXE exit tests; the deploy runbook in the order the gate enforces.
- One statement of fee privacy on Alpha (`FEE_PRIVACY`) for the web and the wallet; one screen that said the sender was hidden is corrected; an FPC evaluation (no change, no sponsoring).
- Alerts from measured data (payment failures, send failures, a stalled node), a `/status` page with measured data only, and the first incident drill.
- Internal security review 2. The closed alpha gate is now enforced before an agreement is opened (R2-1); cap, budget, CSV and lock fixes. It is not an audit; `audit` stays `null`.
- Aztec questions Q1, Q2, Q4, Q5 with repository evidence, and a forum draft for the operator.
- A cUSDC wallet slot behind its nine gates, without changing test-network readiness.

### Closed alpha gates and one source of truth (19 November 2026)

- The test token has no monetary value (PA-1), the wallet says so, and the token model is withdrawn. The read-only preflight checks the on-chain name.
- No route names a company that does not exist. The unused paid-API routes are removed.
- The test token cannot be distributed until `closedAlpha.distributor` records who distributes it (MiCA art. 4(1)(a)).
- Tester admission needs the signed terms (three boxes, hashed) and the operator's sanctions and age checks. These fields are deleted 6 months after the alpha.
- Fee Juice grants to testers are recorded within a budget and checked on the network, with a CSV export for the tax adviser.
- cUSDC has four more gates, and the wallet never lists it while any gate is unmet.
- Third-party marks are recorded with their source. Aztec is named in text until its brand rules are in writing (D-1).
- `docs/legal/` drafts now state the real facts. ADR 005: no upgradeable contracts in the alpha.
- `docs/GLOSSARY.md` forbidden terms are checked in CI (`test/unit/docs/consistency.test.ts`), and false audit claims are removed from `docs/` and `lib/translations.ts`.

### Live activities: the island and the floating call window (19 November 2026)

- One ActivityManager (`lib/activities`, zustand) replaces the old Dynamic Island store. Each activity has static
  attributes and a dynamic state, like ActivityKit: call, payment proof, payment received, recording, message,
  session. Pure priority rules (`priority.ts`) decide what the island shows: one primary, one minimal, a count.
- Privacy by types: an activity holds a 32-character display name, an amount and a token symbol, made only by
  `values.ts`. A message notification names the sender and never shows the message (it used to show a preview).
- The call has one presentation for the whole app: the full-screen stage, the floating window or the island.
  The window is draggable and throwable to the four corners, keyboard-operable (arrows, Enter, Escape, + and -),
  stays above the keyboard and inside the safe areas, remembers its corner and size, and offers the browser's
  picture in picture where it exists. The call and the window share one `layoutId`, so they morph into each other.
- The call survives route changes: the chat is mounted by `ChatKeepAlive` from the root layout and stays alive,
  hidden, while a call is live off `/chat`. A call that ends shows "Call ended" with its length for 2.4 s.
- The wallet's payment proof and incoming payments appear in the island with their real stage; the fake
  waveform of the old minimised call is gone. Reduced motion uses a short fade; dark mode follows the document.
- Tests: `test/unit/activities` (priority edge cases, store lifecycle, geometry, values).

### No fee sponsorship (15 November 2026)

- Product decision: Ledger Chat sponsors no network fee. Every account pays its own fees on Aztec Alpha, with
  Fee Juice it bridges or that a contact bridges for it through a fee link.
- Removed: the LedgerSponsor contract and artifact, `/api/aztec/sponsor` (now 410 at the edge), voucher signing
  and quotas, the wallet's sponsor path, the operator screen, the verify script and workflow, the `/protocol`
  sponsorship metrics, and the `AZTEC_SPONSOR_*` / `NEXT_PUBLIC_AZTEC_SPONSOR*` variables. `sponsoredFpc` is null
  in `deployments/aztec-mainnet.json`. `test/unit/aztec/no-sponsorship.test.ts` keeps it that way.
- Public texts (protocol docs, landing staking paragraph, tokenomics) no longer mention sponsored onboarding.

### Ledger Chat motion: send, presence, ticks, expression panel (15 November 2026)

- Send: the double jump is gone. A confirmed message kept its bubble only by id, which changes from
  `optimistic-…` to the real id, so the bubble remounted and its entrance played again. Bubbles are now keyed
  by a render key that survives confirmation (`clientKey`, `renderKey`, `adoptOptimistic`), the confirmed copy
  keeps its place, and the entrance is one 180 ms CSS animation of transform and opacity, played once.
  The second, smooth scroll of the wrapper on every change is gone; the list scrolls once, before paint.
- Presence: green dot and "Online" / "typing…" cross-fade in a fixed-height header line; the typing bubble
  under the list (which changed its height) is gone; typing timers no longer race, and a message from the
  peer clears "typing…" at once.
- Ticks: clock, one grey (sent), two grey (delivered), two green (read) in one fixed box that cross-fades;
  status only moves forward, and receipts that beat the send confirmation are kept.
- Emojis / Stickers / GIF: 8 px between tabs with a sliding indicator and arrow-key navigation; wider gaps
  between emojis, stickers and GIFs.

### Fix: LedgerSponsor could not pay (15 November 2026)

- `sponsor()` ends the setup phase but lacked `#[allow_phase_change]`; aztec-nr 6.0.0 then fails every real
  sponsored transaction with "Phase change detected on function with phase check". TXE tests stop at the
  fee-payer election, before `end_setup`, so they could not see it. Fixed, recompiled, TXE vectors regenerated;
  `test/unit/aztec/phase-change.test.ts` now requires the attribute on any private function that ends setup.
- The first instance on Alpha (`0x268bb3e4…090aafa8`) is retired: it keeps 74 AZTEC of Fee Juice that cannot be
  withdrawn. A new instance is to be deployed and funded.

### Licence made consistent, README brought to 15 November (15 November 2026)

- Licence: one statement everywhere, `MIT OR Apache-2.0`. `LICENSE` now gives the SPDX expression, the
  scope (code, contracts, circuits, scripts, tests, deployment records and documentation), inbound =
  outbound contributions and the names-and-logos exclusion. `NOTICE` replaces the "All Rights Reserved"
  ownership notice, whose restrictions contradicted both licences, with an Apache-style notice: copyright,
  names and logos, third-party dependencies and the logos of other projects in `public/`. `LICENSE-MIT`
  names the same copyright holders.
- Website: the protocol, company, developers and legal pages, the page metadata, the structured data and
  `llms.txt` said "source available, not open source" under a proprietary licence; they now say open
  source, MIT OR Apache-2.0, with the names and logos excluded.
- README: status as of 15 November; LedgerSponsor deployed on Aztec Alpha (block 30105, 9 AZTEC of Fee
  Juice, verify workflow passes, not yet used) in the status table, section 3, the anchors, R4 and
  questions 7 and 8; TXE counts from the "Aztec contracts" run 43646090307 (escrow 16, identity 20,
  streams 25, sponsor 10); NLnet proposal reference; licence section. `docs/readme/FACTS.md` line numbers
  regenerated and the new values added. `docs/SPONSOR.md`, `docs/MAINNET_READINESS.md` (R4) and
  `docs/STATUS.md` no longer say the sponsor is undeployed or unchecked.

### Fix: a Fee Juice deposit claimed twice blocked every transaction (15 November 2026)

- The sponsor tools (deploy, claim into the sponsor) paid their fee by claiming the operator's own arrived
  deposit and never forgot it, so every later transaction failed with "No non-nullified L1 to L2 message
  found". They now drop it, and any failed send that reports an already-claimed own deposit forgets it
  (`consumedMessageHash`, `healConsumedClaim`); "Claim into the sponsor" retries once, paid from the balance.
- "Claim into the sponsor" counted a failed claim as claimed; a deposit now counts only with a receipt, and
  older entries are tried again. A failed sponsor deployment no longer reports "Deployed".
- The activity list shows the operator's sponsor transactions as "Ledger sponsor", not "Private account created".

### LedgerSponsor on Aztec Alpha (15 November 2026)

- Deployed at `0x268bb3e40fc6fdb39e482ef1214788b5cbedf5ddadb658367ef6df41090aafa8` (block 30105, fee 3.979 AZTEC),
  funded with 9 AZTEC of Fee Juice, recorded in `deployments/aztec-mainnet.json` → `sponsoredFpc`. The workflow
  "Aztec verify sponsor" passes: network, class, server key and the 40 AZTEC cap. Not audited.
- `scripts/aztec/verify-sponsor.mjs` prints the record to add, with the Fee Juice slot the SDK computes.
- Docs: the protocol page no longer says Alpha has no sponsored fee payer.

### LedgerSponsor readiness (14 November 2026)

- Fix: a refused sponsor request no longer uses up anything. Each limit was a separate rate-limit call
  that records every request, so a wallet asking on a day the daily limit was reached lost one of its
  lifetime sponsored transactions per attempt. `lib/aztec/sponsor-quota.ts` takes a slot in both limits
  or in neither, and refuses when Redis does not answer instead of falling back to per-process limits.
  Nothing is counted while the server cannot sign.
- Fix: the wallet no longer sends a sponsored transaction without estimated gas limits (the sponsor
  would refuse it above its 40 AZTEC cap after the voucher was spent); operator transactions are never
  sponsored.
- `scripts/aztec/verify-sponsor.mjs` and the "Aztec verify sponsor" workflow: read-only check of a
  deployed sponsor (network, class, key and cap, Fee Juice, limits, record).
- Contract: TXE tests for voucher id zero and the constructor's zero key and zero cap.
- `docs/SPONSOR.md`: state table, deployment checklist, V2 digest, the Alpha-only signer key, and that
  Fee Juice in the sponsor cannot be withdrawn. /protocol: the 24 h counter now reads "vouchers issued".

### Protocol fee foundation (14 November 2026)

- `lib/protocol/fees.ts`: Phase 0 fee arithmetic (`protocolFee`, `ceilBps`, `minimumAmount`), u128-safe, refusing a
  fee above `maxFeeShareBps` of the amount (finding T-5). Real only in tests: `test/unit/protocol/fees.test.ts`.
- `docs/protocol/FEE_CONTRACT_SPEC.md`: where the fee is taken, the fee note, why the schedule is a compiled
  constant (class ID), test vectors, acceptance criteria and the decisions still open (D-1 to D-5).
- `docs/MAINNET_READINESS.md`: next engineering and operator steps for launch condition 1.

### Launch audit (14 November 2026)
- Calls: the Dockerfile now passes `NEXT_PUBLIC_PEERJS_HOST` / `_KEY` / `_PORT` / `_PATH` to the build. Before, the variables set on Railway never reached the bundle and every call used the public PeerJS cloud. Hanging up releases the camera and microphone before the hang-up message is sent.
- A first-time visitor who opens /chat goes to /connect at once (it waited ~11 s of session retries meant for a sign-in in flight).
- The "[TitaniumGate] Deadlock detected" warning no longer prints on every page load; it only appears if the gate really did not open.
- Docs: MAINNET_READINESS no longer says the first Alpha run is still to be recorded; a broken glossary link fixed.

### Launch day: landing and calls under load
- Landing: a plain headline ("Encrypted messages and private payments, in one place.") and the facts on white cards (network, first private payment in L2 block 29,012, proofs on your device) instead of a badge; the try-it phone is the same iPhone 16 Pro frame as /connect, with the Dynamic Island.
- Calls: `/api/calls/ice` reuses one set of Cloudflare TURN credentials per server instance for half their lifetime (concurrent requests share one upstream call) instead of asking Cloudflare on every call, and has its own rate limit (30 a minute per account or IP).

### Launch on Aztec Alpha
- **14 November 2026: first private payment from Ledger Chat on Aztec Alpha.** 0.10 test tokens, transfer `0x1eb2bb76…40a5`, checkpointed in L2 block 29012; the test token `0x1f49571a…24e5` deployed in block 28992; both confirmed by the mainnet preflight run 43583640304. STATUS, README, the protocol specification and the Aztec dossier no longer say "testnet only".
- NLnet proposal `2027-01-04e` submitted (€40,000, deliverables D-1 to D-5). Under review.
- Landing page, still white (a Light / Dark switch in the hero offers dark, remembered per device): live-on-Alpha hero, the on-chain record, an interactive four-layer stack, a playground to try themes, wallpapers, bubbles and stickers, and where it runs today (web app on iPhone, Android and desktop; App Store and Google Play marked "Soon").
- Phone mockups show the real themes, wallpapers and bubble styles, the sticker picker with a scene, and the verified Aztec address (G7) on the payment chat.
- The launch conditions of the token model, since withdrawn, carry their next step (`LAUNCH_CONDITIONS[].next`); none of conditions 1 to 4 is met.

### Chat appearance and stickers
- **Appearance studio** (Settings → Chat appearance, and Appearance inside a chat): one place with a live preview and three tabs. **40 colour themes** in six families (every pair contrast-tested to WCAG AA), **59 wallpapers** in six families (soft colours, gradients, mesh, patterns, doodles and illustrated scenes, all drawn on the device, nothing downloaded) and **14 bubble styles** (classic tail, soft, elevated, gradient, aurora, glow, glass, tinted…). A chat can keep its own wallpaper; on dark wallpapers the time under messages turns light.
- Fixed: a wallpaper picked in Settings never reached the chat (the chat read ids, Settings stored CSS), and the in-chat picker only offered four bubble styles. Wallpapers are now stored as ids only; values from older builds are mapped.
- **Three original sticker packs** drawn for Ledger Chat (42 stickers): *Nubi & Sol*, a little cloud and a little sun, with couple moments (hug, forehead kiss, smooch, cozy, come here); *Lumi*, a jelly drop; *Spike*, a sassy cactus. Volumetric, die-cut, with idle motion. Impacts buzz on devices that support vibration.
- **Sticker moments**: when a sticker arrives (and when it is tapped) it leaves its bubble and plays a 4–5 s scene over the whole chat: paint that splats on the glass and drips, rain of hearts, lipstick kisses, fireworks, a quake with cracks, money rain, fire, sunrise, night sky… 19 scenes. Reduced motion gets a short still pop; Settings → Chat appearance → Sticker effects turns automatic moments off on a device.

### Sign-in on iPhone (Safari, Chrome)
- **Found 14 November 2026:** signing in from Safari or Chrome on iPhone ended on "The wallet did not return the signature", while the Google app signed. WalletConnect opened the wallet by itself, outside the tap, at the same moment it sent the request; Safari and Chrome followed that link at once, iOS suspended the tab before the request reached the relay, and on return the relay's publish timer rejected it. On iPhone, /connect now holds back that automatic open for the sign-in request, enables "Open … to sign" only once the relay has the request, and opens the wallet from the tap on that exact request (`<wallet>://wc?requestId=…&sessionTopic=…`). The sign-in timer no longer runs while the person is in the wallet, and a request the relay never took while the page stayed in view is sent again. Android, computers and wallet browsers are unchanged (`lib/auth/wc-sign-request.ts`).

### Aztec Alpha (mainnet)
- **Found 11 November 2026:** the Dockerfile declared no `ARG`, so Railway never passed `NEXT_PUBLIC_AZTEC_*` to `next build`. Every production build used the defaults (Aztec test network, no tokens), although the Alpha variables were set in Railway. The `ARG` lines are added; merging them is what switches production to Alpha.
- `scripts/aztec/check-alpha-config.mjs` runs before `next build` and checks `NEXT_PUBLIC_AZTEC_TOKENS` and `NEXT_PUBLIC_AZTEC_AGREEMENT_CAPS` against `deployments/aztec-mainnet.json` (mode `strict` in the Dockerfile: a mismatch fails the build and the running deployment stays).
- The operator's test token (6 decimals) is recorded in `deployments/aztec-mainnet.json`. The mainnet preflight now reads each token's deploy transaction and block and runs `checkTokenInstance`; for the test token it confirmed L2 block 24544 and class `0x067df4dd…91e0`.
- On Alpha the wallet opens with Fee Juice only; Shield, Unshield and Send appear once a token is configured (#40). The chat payment message names the token's symbol, never its internal slot (#40).
- In-app texts name the network: agreement cards, the wallet's first-open note and empty activity, the stream panel, and the chat menus no longer say "Aztec test network" on Alpha.
- Agreements stay off on Alpha: no escrow or stream class is deployed or recorded there.
- **Private wallet storage fixed:** the PXE and wallet stores were opened in the same OPFS pool (`.aztec-kv`); with kv-store 6.0.0 the second open always failed (`pool ".aztec-kv" is already in use by another store instance`). Each store now has its own pool, and the sign-out wipe finds them again (#43).
- The PIN pad no longer flashes before the chat when the PIN screen is off (#43).
- No dead ends on Alpha: the Fee Juice bridge is offered in the wallet panel when the account waits for Fee Juice, the Fee Juice balance is always shown with an Add button, a failed balance read never undoes an open wallet or a confirmed payment, and an unconfirmed transaction stays pending instead of failed.
- Test-network wording removed from the in-app wallet, payment and agreement flow; the send forms show the token's symbol (#41, #42).

## [1.0.0] - 2026-10-20 (never tagged)

### Security
- **Immediate Containment (Block A)**: `requireWallet` session-only authentication, eradication of client spoofable headers (`x-web3-address`, `x-wallet-address`), eliminated `system_handshake` cookie across all backend handlers.
- **Enclave PIN**: Elimination of fallback secrets, timing-safe equality comparisons, mandatory 403 on DELETE without PIN or OTP.
- **SSRF & CSRF**: Implemented `ssrfGuard` IP range validator and strict Origin/Sec-Fetch-Site validation.

### Brand & Assets
- **Logo Restoration**: Fully restored the authentic World Map silhouette logo and clean sans-serif typography across `HLLogo`, `logo-text.png`, `logo-corporate.png`, and system icons, removing all blackletter gothic fonts.

### CI & Testing
- Fixed CI workflows (`ci.yml`, `security.yml`, `system-core.yml`), added branch protection rules and PR security checklist template.
- Added comprehensive unit tests for session, JWT, PIN, and IDOR protection.
- Fuzz testing with fast-check (10,000 runs) on special message parsers and property-based accounting checks.
