// The group call alone: index.html?view=call, call-screen (one shares a screen), call-sharing (you share yours),
// call-many (sixteen through the server) or call-both (a screen and the camera of who shares it).
import { GroupCallScreen, type GroupCallTile } from '@/components/chat/call/GroupCallScreen';
import { useDrawnScreen } from '@/components/chat/e2e/drawnScreen';
import { I18nProvider } from '@/lib/i18n/client';
import es from '@/lib/i18n/messages/es.json';
import own from '@/lib/i18n/messages/es.d/claude-llamada-de-grupo-pantalla.json';
import cloud from '@/lib/i18n/messages/es.d/claude-llamada-de-grupo-cloudflare.json';
import weak from '@/lib/i18n/messages/es.d/claude-llamadas-calidad-adaptativa.json';

const A = (n: number) => `0x${String(n).padStart(40, '0')}`;
const tile = (n: number, name: string, o: Partial<GroupCallTile> = {}): GroupCallTile => ({ key: name, name, address: A(n), me: false, stream: null, mic: true, cam: false, link: 'connected', ...o });
const noop = () => undefined;

export default function Preview() {
  const view = new URLSearchParams(location.search).get('view') ?? 'call';
  const both = view === 'call-both'; const many = view === 'call-many';
  const drawn = useDrawnScreen(view === 'call-screen' || both); const shared = !!drawn;
  const tiles = [
    tile(1, 'Lucía R.', shared ? { cam: true, screen: true, screenAt: 1, stream: drawn, ...(both ? { screenStream: drawn } : {}) } : {}),
    ...(many ? Array.from({ length: 12 }, (_, i) => tile(20 + i, ['Nora V.', 'Iván S.', 'Julia M.', 'Pau F.', 'Sara L.', 'Teo B.', 'Alba C.', 'Hugo D.', 'Irene G.', 'Leo N.', 'Vera Q.', 'Bruno Z.'][i], { mic: i % 3 !== 0 })) : []),
    tile(2, 'Marco P.', { mic: false }), tile(3, 'Aiko T.', view === 'call' ? {} : { held: true }), tile(9, 'Tú', { me: true }),
  ];
  return (
    <I18nProvider locale={'es' as never} messages={{ ...weak, ...own, ...cloud, ...es } as never}>
      <GroupCallScreen groupName="Cena de los jueves" elapsed={1930} tiles={tiles} speakerKey="Lucía R." mic cam={false} micDenied={false} camDenied={false}
        sharing={view === 'call-sharing'} cloud={both || many} onScreen={noop} outputs={[{ id: 'default', label: 'Altavoces del ordenador' }, { id: 'bt', label: 'Auriculares Bluetooth' }]} output="bt" onOutput={noop}
        onMic={noop} onCam={noop} onLeave={noop} onMinimize={noop} onClose={noop} />
    </I18nProvider>
  );
}
