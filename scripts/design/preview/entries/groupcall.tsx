// The group call alone: index.html?view=call, call-screen (one shares a screen) or call-sharing (you share yours).
import { GroupCallScreen, type GroupCallTile } from '@/components/chat/call/GroupCallScreen';
import { useDrawnScreen } from '@/components/chat/e2e/drawnScreen';
import { I18nProvider } from '@/lib/i18n/client';
import es from '@/lib/i18n/messages/es.json';
import own from '@/lib/i18n/messages/es.d/claude-llamada-de-grupo-pantalla.json';
import weak from '@/lib/i18n/messages/es.d/claude-llamadas-calidad-adaptativa.json';

const A = (n: number) => `0x${String(n).padStart(40, '0')}`;
const tile = (n: number, name: string, o: Partial<GroupCallTile> = {}): GroupCallTile => ({ key: name, name, address: A(n), me: false, stream: null, mic: true, cam: false, link: 'connected', ...o });
const noop = () => undefined;

export default function Preview() {
  const view = new URLSearchParams(location.search).get('view') ?? 'call';
  const drawn = useDrawnScreen(view === 'call-screen'); const shared = !!drawn;
  const tiles = [
    tile(1, 'Lucía R.', shared ? { cam: true, screen: true, screenAt: 1, stream: drawn } : {}),
    tile(2, 'Marco P.', { mic: false }), tile(3, 'Aiko T.', view === 'call' ? {} : { held: true }), tile(9, 'Tú', { me: true }),
  ];
  return (
    <I18nProvider locale={'es' as never} messages={{ ...weak, ...own, ...es } as never}>
      <GroupCallScreen groupName="Cena de los jueves" elapsed={1930} tiles={tiles} speakerKey="Lucía R." mic cam={false} micDenied={false} camDenied={false}
        sharing={view === 'call-sharing'} onScreen={noop} outputs={[{ id: 'default', label: 'Altavoces del ordenador' }, { id: 'bt', label: 'Auriculares Bluetooth' }]} output="bt" onOutput={noop}
        onMic={noop} onCam={noop} onLeave={noop} onMinimize={noop} onClose={noop} />
    </I18nProvider>
  );
}
