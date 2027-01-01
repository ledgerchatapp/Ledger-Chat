// What the bridge itself tells the owner, without the model: when the hourly budget runs out, when nobody
// is reading (the session ended, or Claude reached its usage limit), and when the program closes.
// These are the only messages the agent sends on its own. LEDGERCHAT_LANGUAGE picks the language.
export const LANGUAGES = ['en', 'es', 'ro'];

const TEXT = {
  en: {
    cut: (n) => `Your message was longer than ${n} characters and I only read the beginning. Send the rest in another message.`,
    noWorks: 'I cannot do works in the cloud from here. On the computer, open the Ledger Chat Agent, or run "ledgerchat-agent works-key" and then "ledgerchat-agent run".',
    worksOnly: 'Here I only do the works you ask for from a chat. /status says how they are going.',
    worksStatus: (n) => (n ? `${n} work(s) going on in the cloud.` : 'No work going on in the cloud.'),
    nightOn: (at) => `Good night. I will not write until ${at}. Then you get one message with everything.`,
    nightOff: 'You are up. I write as usual again.',
    nightBad: 'I could not understand until when to be quiet. Press it again.',
    reportMore: (n) => `And ${n} more. Ask for them in Works.`,
    work: {
      queued: 'Received. I start now.', turn: 'Waiting for its turn: three are already going.', working: 'Working on it.', ready: 'It is ready.',
      parked: (cap) => `It reached its limit of ${cap} and stopped there. Nothing is lost: raise the limit to go on.`,
      stopped: 'Stopped, as you asked.', erased: 'Erased from Anthropic.', unmet: 'It is ready, but not everything you asked for was met.', unchecked: 'It is ready. Its check did not finish, so look at it with more care.',
      noKey: 'This computer has no Anthropic key for works. Run "ledgerchat-agent works-key" there.', key: 'Anthropic did not accept the key of this computer. Run "ledgerchat-agent works-key" there.',
      credit: 'Your Anthropic account has no credit left. Add some and ask again.', forbidden: 'Your Anthropic account does not allow works in the cloud.', declined: 'Anthropic turned it down.',
      busy: 'Anthropic was too busy and gave up. Ask again.', refused: 'Claude declined to do this.', blocked: 'It asked for a permission that nobody can give, so it was stopped.', ended: 'It ended before finishing.',
      pieces: 'Part of your request did not arrive, so nothing was started. Ask again.', unreadable: 'Your request did not arrive well, so nothing was started. Ask again.', goal: 'It does not say what to do, or it is too long.',
      quotesAndWeb: 'With messages of other people added, a work cannot use the web. Take one of the two out.', locked: 'The agent is locked. Unlock it on the computer.', unknown: 'I do not have that work any more.',
      resumed: 'Received. I go on.', notRaised: 'That limit is not above what it has already spent.',
    },
    permission: (tool) => (tool ? `Claude wants to use ${tool} with:` : 'Claude wants to run:'),
    projects: (list, cur) => `${list.map((p) => `${p.name === cur ? '→ ' : '   '}${p.name} (${p.profile})`).join('\n')}\nSwitch with /project NAME`,
    project: (p) => `Now working in ${p.name} (profile "${p.profile}").`,
    noProject: (n) => `There is no project called ${n}. Send /projects to see them.`,
    locked: 'Locked. I will do nothing until "ledgerchat-agent unlock" is typed on the computer.',
    still: (min, doing = '', steps = 0) => `Still working (${min} min)${doing ? `: ${doing}` : ''}${steps ? `, ${steps} steps so far` : ''}. /stop stops me.`,
    step: (kind, target) => ({ read: `reading ${target}`, edit: `editing ${target}`, search: `searching ${target}`, run: `running ${target}`, ask: 'waiting for your answer', notify: 'writing to you', other: `using ${target}` }[kind] ?? ''),
    more: (left) => `There is more: ${left} more message(s). Send /more for the next part.`,
    noMore: 'There is nothing more to show.',
    staleStop: 'That task had already finished, so nothing was stopped.',
    staleMore: 'That answer is no longer kept: a newer one replaced it.',
    log: (rows) => (rows.length ? rows.join('\n') : 'Nothing yet.'),
    limit: (n, at) => `I have reached my limit of ${n} messages per hour, so I will not write again until ${at}. Your messages are saved; I will read them.`,
    away: 'I am not reading messages right now: my session may have ended or reached its usage limit. Your message is saved and I will read it when I am back.',
    bye: 'I am disconnecting: the program running me has closed. Anything you write is saved for next time.',
    ready: (folder, profile) => `I am listening. Write me a task and I will work on it in ${folder} (profile "${profile}"). Send /help for commands.`,
    working: 'On it. I will write when I am done; send /stop to stop me.',
    queued: 'Got it. I will take it into account in the current task, or do it right after.',
    stopped: 'Stopped. Nothing else will run until you write again.',
    timeout: (min) => `I stopped the task after ${min} minutes without finishing. Send it again in smaller steps, or ask for the next part.`,
    failed: (why) => `The task did not finish: ${why}`,
    claudeLimit: (why) => `Claude has reached its usage limit, so I cannot work right now: ${why}. Your messages are saved; send them again once the limit resets.`,
    newSession: 'Fresh start: I have forgotten our previous conversation.',
    nothing: 'Done, with nothing to report.',
    help: '/status: what I am doing\n/stop: stop the current task\n/new: start a fresh conversation\n/projects: your folders\n/project NAME: work in another folder\n/log: the last things I did\n/more: the rest of a long answer\n/lock: block me until I am unlocked on the computer\n/help: this list\nAnything else is a task.',
    status: (s) => `${s.running ? `Working for ${s.minutes} min${s.doing ? `: ${s.doing}` : ''}.` : 'Idle, waiting for you.'}${s.waiting?.length ? ` Waiting for your answer to ${s.waiting.join(', ')}.` : ''} Folder: ${s.folder}. Profile: ${s.profile}. ${s.queued ? `${s.queued} message(s) waiting. ` : ''}${s.session ? 'Continuing our conversation.' : 'No conversation yet.'}`,
  },
  es: {
    cut: (n) => `Tu mensaje pasaba de ${n} caracteres y solo he leído el principio. Envíame el resto en otro mensaje.`,
    noWorks: 'Desde aquí no puedo hacer trabajos en la nube. En el ordenador, abre Ledger Chat Agent, o ejecuta "ledgerchat-agent works-key" y después "ledgerchat-agent run".',
    worksOnly: 'Aquí solo hago los trabajos que me pides desde un chat. /status dice cómo van.',
    worksStatus: (n) => (n ? `${n} trabajo(s) en marcha en la nube.` : 'Ningún trabajo en marcha en la nube.'),
    nightOn: (at) => `Buenas noches. No te escribo hasta las ${at}. Entonces te llega un solo mensaje con todo.`,
    nightOff: 'Ya estás. Vuelvo a escribirte como siempre.',
    nightBad: 'No he entendido hasta cuándo callar. Púlsalo otra vez.',
    reportMore: (n) => `Y ${n} más. Pídelos en Trabajos.`,
    work: {
      queued: 'Recibido. Empiezo ya.', turn: 'Espera su turno: ya hay tres en marcha.', working: 'En ello.', ready: 'Está listo.',
      parked: (cap) => `Llegó a su tope de ${cap} y se paró ahí. No se ha perdido nada: sube el tope para seguir.`,
      stopped: 'Parado, como pediste.', erased: 'Borrado de Anthropic.', unmet: 'Está listo, pero no cumple todo lo que pediste.', unchecked: 'Está listo. Su comprobación no terminó: míralo con más cuidado.',
      noKey: 'Este ordenador no tiene una clave de Anthropic para trabajos. Ejecuta ahí "ledgerchat-agent works-key".', key: 'Anthropic no acepta la clave de este ordenador. Ejecuta ahí "ledgerchat-agent works-key".',
      credit: 'Tu cuenta de Anthropic se ha quedado sin saldo. Añade y vuelve a pedirlo.', forbidden: 'Tu cuenta de Anthropic no permite trabajos en la nube.', declined: 'Anthropic lo ha rechazado.',
      busy: 'Anthropic estaba saturado y lo dejó. Pídelo otra vez.', refused: 'Claude no ha querido hacer esto.', blocked: 'Pidió un permiso que nadie puede darle, así que lo he parado.', ended: 'Se acabó antes de terminar.',
      pieces: 'Una parte de tu encargo no llegó, así que no he empezado nada. Pídelo otra vez.', unreadable: 'Tu encargo no llegó bien, así que no he empezado nada. Pídelo otra vez.', goal: 'No dice qué hay que hacer, o es demasiado largo.',
      quotesAndWeb: 'Con mensajes de otras personas, un trabajo no puede usar la web. Quita una de las dos cosas.', locked: 'El agente está bloqueado. Desbloquéalo en el ordenador.', unknown: 'Ese trabajo ya no lo tengo.',
      resumed: 'Recibido. Sigo.', notRaised: 'Ese tope no supera lo que ya ha gastado.',
    },
    permission: (tool) => (tool ? `Claude quiere usar ${tool} con:` : 'Claude quiere ejecutar:'),
    projects: (list, cur) => `${list.map((p) => `${p.name === cur ? '→ ' : '   '}${p.name} (${p.profile})`).join('\n')}\nCambia con /project NOMBRE`,
    project: (p) => `Ahora trabajo en ${p.name} (perfil "${p.profile}").`,
    noProject: (n) => `No hay ningún proyecto llamado ${n}. Envía /projects para verlos.`,
    locked: 'Bloqueado. No haré nada hasta que se escriba "ledgerchat-agent unlock" en el ordenador.',
    still: (min, doing = '', steps = 0) => `Sigo trabajando (${min} min)${doing ? `: ${doing}` : ''}${steps ? `, ${steps} pasos hasta ahora` : ''}. /stop me para.`,
    step: (kind, target) => ({ read: `leyendo ${target}`, edit: `editando ${target}`, search: `buscando ${target}`, run: `ejecutando ${target}`, ask: 'esperando tu respuesta', notify: 'escribiéndote', other: `usando ${target}` }[kind] ?? ''),
    more: (left) => `Hay más: ${left} mensaje(s) más. Envía /more para ver la siguiente parte.`,
    noMore: 'No hay nada más que mostrar.',
    staleStop: 'Esa tarea ya había terminado, así que no he parado nada.',
    staleMore: 'Esa respuesta ya no se guarda: la sustituyó otra más reciente.',
    log: (rows) => (rows.length ? rows.join('\n') : 'Todavía nada.'),
    limit: (n, at) => `He llegado a mi límite de ${n} mensajes por hora, así que no volveré a escribirte hasta las ${at}. Tus mensajes quedan guardados y los leeré.`,
    away: 'Ahora mismo no estoy leyendo mensajes: mi sesión puede haber terminado o haber llegado a su límite de uso. Tu mensaje queda guardado y lo leeré cuando vuelva.',
    bye: 'Me desconecto: el programa que me ejecuta se ha cerrado. Lo que escribas queda guardado para la próxima vez.',
    ready: (folder, profile) => `Te escucho. Escríbeme una tarea y la haré en ${folder} (perfil "${profile}"). Envía /help para ver los comandos.`,
    working: 'Me pongo con ello. Te escribo al terminar; envía /stop para pararme.',
    queued: 'Recibido. Lo tendré en cuenta en la tarea actual o lo haré justo después.',
    stopped: 'Parado. No haré nada más hasta que me escribas.',
    timeout: (min) => `He parado la tarea tras ${min} minutos sin terminar. Pídemela en pasos más pequeños o pídeme la siguiente parte.`,
    failed: (why) => `La tarea no terminó: ${why}`,
    claudeLimit: (why) => `Claude ha llegado a su límite de uso, así que ahora no puedo trabajar: ${why}. Tus mensajes quedan guardados; envíamelos de nuevo cuando se reinicie el límite.`,
    newSession: 'Empezamos de cero: he olvidado la conversación anterior.',
    nothing: 'Hecho, sin nada que contar.',
    help: '/status: qué estoy haciendo\n/stop: parar la tarea actual\n/new: empezar una conversación nueva\n/projects: tus carpetas\n/project NOMBRE: trabajar en otra carpeta\n/log: lo último que he hecho\n/more: el resto de una respuesta larga\n/lock: bloquearme hasta que me desbloquees en el ordenador\n/help: esta lista\nTodo lo demás es una tarea.',
    status: (s) => `${s.running ? `Trabajando desde hace ${s.minutes} min${s.doing ? `: ${s.doing}` : ''}.` : 'Libre, esperándote.'}${s.waiting?.length ? ` Espero tu respuesta a ${s.waiting.join(', ')}.` : ''} Carpeta: ${s.folder}. Perfil: ${s.profile}. ${s.queued ? `${s.queued} mensaje(s) en espera. ` : ''}${s.session ? 'Seguimos la conversación.' : 'Aún no hay conversación.'}`,
  },
  ro: {
    cut: (n) => `Mesajul tău avea peste ${n} de caractere și am citit doar începutul. Trimite-mi restul în alt mesaj.`,
    noWorks: 'De aici nu pot face lucrări în cloud. Pe calculator, deschide Ledger Chat Agent sau rulează "ledgerchat-agent works-key" și apoi "ledgerchat-agent run".',
    worksOnly: 'Aici fac doar lucrările pe care mi le ceri dintr-un chat. /status îți spune cum merg.',
    worksStatus: (n) => (n ? `${n} lucrare(i) în curs în cloud.` : 'Nicio lucrare în curs în cloud.'),
    nightOn: (at) => `Noapte bună. Nu îți scriu până la ${at}. Atunci primești un singur mesaj cu tot.`,
    nightOff: 'Te-ai trezit. Îți scriu din nou ca de obicei.',
    nightBad: 'Nu am înțeles până când să tac. Apasă din nou.',
    reportMore: (n) => `Și încă ${n}. Cere-le din Lucrări.`,
    work: {
      queued: 'Am primit. Încep acum.', turn: 'Își așteaptă rândul: sunt deja trei în curs.', working: 'Mă ocup.', ready: 'Este gata.',
      parked: (cap) => `A ajuns la limita de ${cap} și s-a oprit acolo. Nu s-a pierdut nimic: mărește limita ca să continue.`,
      stopped: 'Oprit, cum ai cerut.', erased: 'Șters de la Anthropic.', unmet: 'Este gata, dar nu îndeplinește tot ce ai cerut.', unchecked: 'Este gata. Verificarea nu s-a terminat, așa că uită-te cu mai multă atenție.',
      noKey: 'Calculatorul acesta nu are o cheie Anthropic pentru lucrări. Rulează acolo "ledgerchat-agent works-key".', key: 'Anthropic nu acceptă cheia acestui calculator. Rulează acolo "ledgerchat-agent works-key".',
      credit: 'Contul tău Anthropic nu mai are credit. Adaugă și cere din nou.', forbidden: 'Contul tău Anthropic nu permite lucrări în cloud.', declined: 'Anthropic a refuzat cererea.',
      busy: 'Anthropic era suprasolicitat și a renunțat. Cere din nou.', refused: 'Claude nu a vrut să facă asta.', blocked: 'A cerut o permisiune pe care nu i-o poate da nimeni, așa că a fost oprită.', ended: 'S-a încheiat înainte de a termina.',
      pieces: 'O parte din cerere nu a ajuns, așa că nu am început nimic. Cere din nou.', unreadable: 'Cererea nu a ajuns bine, așa că nu am început nimic. Cere din nou.', goal: 'Nu spune ce e de făcut sau este prea lungă.',
      quotesAndWeb: 'Cu mesaje ale altor persoane, o lucrare nu poate folosi webul. Scoate unul dintre cele două.', locked: 'Agentul este blocat. Deblochează-l pe calculator.', unknown: 'Nu mai am lucrarea aceea.',
      resumed: 'Am primit. Continui.', notRaised: 'Limita aceea nu depășește ce a cheltuit deja.',
    },
    permission: (tool) => (tool ? `Claude vrea să folosească ${tool} cu:` : 'Claude vrea să ruleze:'),
    projects: (list, cur) => `${list.map((p) => `${p.name === cur ? '→ ' : '   '}${p.name} (${p.profile})`).join('\n')}\nSchimbă cu /project NUME`,
    project: (p) => `Acum lucrez în ${p.name} (profil „${p.profile}").`,
    noProject: (n) => `Nu există niciun proiect numit ${n}. Trimite /projects ca să le vezi.`,
    locked: 'Blocat. Nu fac nimic până când nu se scrie "ledgerchat-agent unlock" pe calculator.',
    still: (min, doing = '', steps = 0) => `Încă lucrez (${min} min)${doing ? `: ${doing}` : ''}${steps ? `, ${steps} pași până acum` : ''}. /stop mă oprește.`,
    step: (kind, target) => ({ read: `citesc ${target}`, edit: `editez ${target}`, search: `caut ${target}`, run: `rulez ${target}`, ask: 'aștept răspunsul tău', notify: 'îți scriu', other: `folosesc ${target}` }[kind] ?? ''),
    more: (left) => `Mai este: încă ${left} mesaj(e). Trimite /more pentru partea următoare.`,
    noMore: 'Nu mai este nimic de arătat.',
    staleStop: 'Sarcina aceea se terminase deja, așa că nu am oprit nimic.',
    staleMore: 'Răspunsul acela nu mai este păstrat: l-a înlocuit unul mai nou.',
    log: (rows) => (rows.length ? rows.join('\n') : 'Încă nimic.'),
    limit: (n, at) => `Am ajuns la limita de ${n} mesaje pe oră, așa că nu îți mai scriu până la ${at}. Mesajele tale sunt salvate și le voi citi.`,
    away: 'Acum nu citesc mesajele: sesiunea mea s-a încheiat sau a atins limita de utilizare. Mesajul tău este salvat și îl voi citi când revin.',
    bye: 'Mă deconectez: programul care mă rulează s-a închis. Ce îmi scrii rămâne salvat pentru data viitoare.',
    ready: (folder, profile) => `Te ascult. Scrie-mi o sarcină și o fac în ${folder} (profil „${profile}"). Trimite /help pentru comenzi.`,
    working: 'Mă ocup. Îți scriu când termin; trimite /stop ca să mă oprești.',
    queued: 'Am primit. Țin cont de el în sarcina curentă sau îl fac imediat după.',
    stopped: 'Oprit. Nu mai fac nimic până nu îmi scrii din nou.',
    timeout: (min) => `Am oprit sarcina după ${min} minute fără să o termin. Trimite-mi-o în pași mai mici sau cere-mi partea următoare.`,
    failed: (why) => `Sarcina nu s-a terminat: ${why}`,
    claudeLimit: (why) => `Claude a atins limita de utilizare, așa că acum nu pot lucra: ${why}. Mesajele tale sunt salvate; retrimite-le după resetarea limitei.`,
    newSession: 'O luăm de la capăt: am uitat conversația anterioară.',
    nothing: 'Gata, nimic de raportat.',
    help: '/status: ce fac acum\n/stop: opresc sarcina curentă\n/new: o conversație nouă\n/projects: dosarele tale\n/project NUME: lucrez în alt dosar\n/log: ultimele lucruri făcute\n/more: restul unui răspuns lung\n/lock: mă blochezi până la deblocarea de pe calculator\n/help: lista aceasta\nOrice altceva este o sarcină.',
    status: (s) => `${s.running ? `Lucrez de ${s.minutes} min${s.doing ? `: ${s.doing}` : ''}.` : 'Liber, te aștept.'}${s.waiting?.length ? ` Aștept răspunsul tău la ${s.waiting.join(', ')}.` : ''} Dosar: ${s.folder}. Profil: ${s.profile}. ${s.queued ? `${s.queued} mesaj(e) în așteptare. ` : ''}${s.session ? 'Continuăm conversația.' : 'Încă nu avem o conversație.'}`,
  },
};

/**
 * The last line of a notice that the owner can act on with one tap: "→ /stop", "→ /more". Language-neutral,
 * so Ledger Chat can show it as a button (lib/agents/protocol.ts, AGENT_ACTIONS); any other XMTP app shows
 * the line as it is, which still says what to send.
 */
export const ACTIONS = ['/more', '/stop'];
/** Task and answer ids: the same alphabet as question codes (no 0/O, 1/I). */
export const ACTION_ID_RE = /^[A-HJ-NP-Z2-9]{4}$/;
/**
 * "→ /stop K7Q2": the id names the task (or the answer, for /more) the button belongs to, so an old card
 * can never stop a newer task or page through a newer answer.
 */
export function withAction(text, action, id = null) {
  if (!ACTIONS.includes(action)) throw new Error(`unknown action ${action}`);
  if (id !== null && !ACTION_ID_RE.test(id)) throw new Error(`bad action id ${id}`);
  return `${text}\n\n→ ${action}${id ? ` ${id}` : ''}`;
}

export function notice(lang, key, ...args) {
  const t = TEXT[LANGUAGES.includes(lang) ? lang : 'en'][key];
  return typeof t === 'function' ? t(...args) : t;
}

/** "HH:MM" on this computer's clock, which is the owner's when the agent runs on their machine. */
export function clockTime(ms) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
