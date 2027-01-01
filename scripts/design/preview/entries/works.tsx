// Living chats: index.html?view=list (the chats, with their works), works, sleep, night, ask, quote or agent (the chat with the agent).
import React, { useEffect, useMemo } from 'react';
import { AskWork } from '@/components/works/AskWork';
import { ChatWorkLine } from '@/components/works/WorkLine';
import { AskedCard, WorkMessageCard } from '@/components/works/WorkMessages';
import { WorksList } from '@/components/works/WorksList';
import { WorksRow } from '@/components/works/WorksRow';
import { ChatListRow } from '@/components/chat/list/ChatListRow';
import { ChatListSection } from '@/components/chat/list/ChatListChrome';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { Sheet } from '@/components/chat/ui/kit';
import { I18nProvider } from '@/lib/i18n/client';
import es from '@/lib/i18n/messages/es.json';
import own from '@/lib/i18n/messages/es.d/claude-chats-vivos.json';
import phone from '@/lib/i18n/messages/es.d/claude-agente-en-el-movil.json';
import more from '@/lib/i18n/messages/es.d/claude-agente-mejoras.json';
import { boardOf, type AgentMsg } from '@/lib/works/board';
import { nightText, parseWorkMessage, readAsked, writeOrder } from '@/lib/works/protocol';
import { setWorks, type WorksState } from '@/lib/works/store';

const A = (n: number) => `0x${String(n).padStart(40, '0')}`;
const AGENT = A(99);
const PEOPLE = [{ n: 1, name: 'Marta', last: 'La del molino me encanta', code: 'K7Q2' }, { n: 2, name: 'Equipo web', last: 'Mañana lo vemos', code: 'M3PA' }, { n: 3, name: 'Ana, piso', last: '¿Martes o jueves?', code: 'P9TT' }, { n: 4, name: 'Mamá', last: '¿Vienes a comer el domingo?', code: '' }, { n: 5, name: 'Radu', last: 'Te paso la factura', code: 'B5XC' }];
let id = 0;
const noop = () => undefined;

function messages(view: string): AgentMsg[] {
  const t = Date.now() - 3600_000;
  const me = (text: string, at: number) => ({ id: `m${++id}`, text, mine: true, at: t + at });
  const it = (text: string, at: number) => ({ id: `a${++id}`, text: `[Casa] ${text}`, mine: false, at: t + at });
  const ask = (code: string, goal: string, at: number, cap: 100 | 200 = 100) => writeOrder(code, { goal, done: [], cap, web: true, quotes: [], lang: 'es' }).map((x, i) => me(x, at + i));
  return [
    ...ask('K7Q2', 'Compara fincas cerca de Bucarest para 80 personas en junio y dame tres', 1, 200), it('Work K7Q2 working 3/5 $0.41\nComparando precios: 8 de 12\n\n→ /stop K7Q2', 10),
    ...ask('M3PA', 'Resume qué cambia en la ley de contraseñas y qué nos toca hacer', 20), it('Work M3PA ready 4/4 $0.27\nOs afectan dos de los cinco cambios. El más urgente es el aviso a los usuarios antes de marzo.\n\n→ /more M3PA', 30),
    ...ask('P9TT', 'Prepara las preguntas para la visita del piso', 40), it('Work P9TT asks 2/3 $0.12\n¿Qué día prefieres para la visita?\n1) Martes   2) Jueves', 50),
    ...ask('B5XC', 'Busca tres impresoras buenas por menos de 200 euros', 60),
    ...(view === 'night' ? [me(nightText(new Date(Date.now() + 8 * 3600_000)), 70)] : []),
    ...(view === 'agent' ? [it('Report 2027-01-02\n\nWork P9TT asks 2/3 $0.12\n¿Qué día prefieres para la visita?\n1) Martes   2) Jueves\n\nWork M3PA ready 4/4 $0.27\nOs afectan dos de los cinco cambios. El más urgente es el aviso a los usuarios antes de marzo.\n\nWork K7Q2 parked 4/5 $2.01\nLlegó a su tope de $2.00 y se paró ahí. No se ha perdido nada: sube el tope para seguir.', 80)] : []),
  ];
}

export default function Preview() {
  const view = new URLSearchParams(location.search).get('view') ?? 'list';
  const msgs = useMemo(() => messages(view), [view]);
  const state = useMemo<WorksState>(() => ({ on: true, agents: [{ address: AGENT, name: 'Casa' }], board: boardOf(AGENT, msgs, Date.now()), chats: Object.fromEntries(PEOPLE.filter((p) => p.code).map((p) => [p.code, A(p.n)])), seen: '' }), [msgs]);
  useEffect(() => { setWorks(state); }, [state]);
  const nameOf = (c: string) => PEOPLE.find((p) => p.code === c)?.name ?? null;
  const list = (
    <div className="bg-[#fff9f2] h-full overflow-auto pt-4">
      <WorksRow />
      <ChatListSection>
        {PEOPLE.map((p, i) => <ChatListRow key={p.n} peerAddress={A(p.n)} displayLabel={p.name} verified={i === 2} isMuted={false} isPinned={false} isActive={false} online={false} timeLabel={`1${i}:0${i}`} preview={p.last} isDm lastMine={null} readReceipts unreadCount={i === 3 ? 1 : 0} avatar={<UserAvatar address={A(p.n)} size={48} />} work={<ChatWorkLine peer={A(p.n)} />} onClick={noop} onContextMenu={noop} />)}
      </ChatListSection>
    </div>
  );
  return (
    <I18nProvider locale={'es' as never} messages={{ ...more, ...phone, ...own, ...es } as never}>
      {view === 'agent' ? (
        <div className="bg-[#fff9f2] h-full overflow-auto flex flex-col gap-3 p-3">
          {msgs.map((m) => { const w = m.mine ? null : parseWorkMessage(m.text), a = m.mine ? readAsked(m.text) : null; return w ? <WorkMessageCard key={m.id} message={w} linkName="Casa" agent={AGENT} /> : a ? <div key={m.id} className="self-end"><AskedCard asked={a} /></div> : null; })}
        </div>
      ) : list}
      <Sheet open={view === 'works' || view === 'sleep' || view === 'night'} onClose={noop} title="Trabajos">
        <WorksList board={state.board} nameOf={nameOf} hour="08:00" onHour={noop} onSleep={noop} onUp={noop} onOpenAgent={noop} hasAgent />
      </Sheet>
      <Sheet open={view === 'none'} onClose={noop} title="Trabajos"><WorksList board={state.board} nameOf={nameOf} hour="08:00" onHour={noop} onSleep={noop} onUp={noop} onOpenAgent={noop} hasAgent={false} /></Sheet>
      <Sheet open={view === 'ask' || view === 'quote'} onClose={noop} title="Pedir un trabajo" subtitle="Marta">
        <AskWork agents={[{ address: AGENT, name: 'Casa' }]} busy={false} onAsk={noop} quote={view === 'quote' ? { text: '¿Está libre el molino el 12 de junio? Nos hace falta saberlo esta semana.', mine: false, before: [{ text: 'Hola', who: 1 }, { text: 'A mí me gusta el molino', who: 0 }] } : null} />
      </Sheet>
    </I18nProvider>
  );
}
