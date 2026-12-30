# Verificación: que Ledger Chat suene con todo cerrado (30-12-2026)

Pedido por el operador en el chat ese día («Integra absolutamente todo… que suenen en app cuando entramos en ledgerchat.org y añadimos en iPhone en pantalla de inicio»). Sigue `docs/plan/PROMPT_AVISOS_Y_LLAMADAS_MOVIL_CERRADO_2026-12-30.md`. Revisión interna. Sin transacciones.

**En una frase:** el relé avisa en producción, y una llamada suena, se contesta, se rechaza y se calla con la app cerrada en un Chrome de verdad. **Ningún teléfono real lo ha probado todavía.**

## Qué fallaba y qué cambia

| Antes | Ahora |
|---|---|
| El relé de producción llevaba cinco días en la 0.2.0, con los avisos apagados. Railway miraba un repositorio sin la carpeta `relay` | Repositorio bueno, disco en `/data`, avisos encendidos desde las 18:48 UTC. Se mira cada dos horas |
| Colgar no callaba el teléfono del otro: «Llamada entrante» hasta 40 s | Se calla y queda «Llamada perdida». Si se atendió en otro aparato, lo dice |
| El aviso pasaba a «perdida» a los 40 s y quien llamaba esperaba 45 | 60 s en los tres sitios, y una prueba que los compara |
| Una llamada con el teléfono apagado no dejaba rastro | «Llamada perdida» espera tres días |
| Tocar el aviso abría la lista de chats | Abre ese chat, y «Responder» contesta esa llamada |
| No decía quién | Lo dice, si la persona deja que se vea. Lo escribe su aparato; el relé no lo sabe |
| No se podía rechazar sin abrir la app | Se puede, y quien llama lo ve |
| «No molestar» decía «Las llamadas siguen sonando» y no era verdad con la app detrás ni cerrada | Lo es |
| Un aviso que el relé, Google o Apple no cogían se perdía sin decirlo | Se reintenta, se cuenta y se escribe |
| En un iPhone la llamada podía sonar en silencio dentro de la app: el sonido nacía fuera de un toque | Usa el sonido de toda la página, despierto desde el primer toque. Si no puede oírse, suena el aviso del sistema |
| Un iPhone no llegaba a pedir el permiso: se pedía después de esperar a la red | Una tarjeta lo pide dentro del toque |
| Los pasos para la pantalla de inicio eran los de iOS 18 | Los de iOS 26, y dicen que allí hay que entrar otra vez |
| En Android una llamada era un aviso corriente | La app 1.2.0 la dibuja como una llamada, con el tono del teléfono y sobre el bloqueo |

## Qué se ha comprobado

| Qué | Cómo | Resultado |
|---|---|---|
| El relé en producción | `https://relay.ledgerchat.org/v0/info` | 0.3.0, avisos y llamadas activos. La 0.4.0 sale al fusionar esto |
| El trabajador, el relé y un PeerJS de verdad, en Chrome 159 | `scripts/ui/wake-alerts.mjs` | 10 de 10. Sigue sonando a los 34 s; al colgar se calla en 0,1 s; «Rechazar» llega a quien llama en 1,5 s sin abrir nada |
| La app de verdad, dos personas | `scripts/ui/calls-two-person.mjs`, `ONLY=closed-phone` | 5 de 5: nadie contesta, contesta otro aparato, se rechaza en otro, se cierra la página al llamar, y «Responder» desde el aviso |
| Que las llamadas de siempre siguen bien | El mismo banco: colgar, rechazar, cancelar, a la vez | 7 de 7, sin errores de página |
| Cada estado del trabajador, almacenamiento cerrado o atascado, Safari | `test/unit/push/wake/worker.test.ts` | Pasa |
| Códigos, final de la llamada, reintentos, libro del aparato, cerrar sesión | `test/unit/push/wake/wake.dom.test.ts`, con el relé de verdad | Pasa |
| Lo que ve y oye una persona | `test/unit/push/wake/screens.dom.test.ts`, y capturas a 360 y 390 px en español, alemán y ruso | Pasa |
| El relé: final de una llamada, 429, contador, prueba del aparato, aparatos viejos | `relay/test/cases.mjs` | 30 de 30 |
| Android | Compila contra la librería de Android 16. `RingTest.java` y el paquete los pasa GitHub en el PR | Ver el PR |
| Que las pruebas ven los fallos | 21 defectos puestos a propósito, de uno en uno | Se notan los 21. Tres no se notaban a la primera, y tienen prueba nueva |

El servicio push es un sustituto en todas ellas: abre lo que manda el relé y se lo da a Chrome con su orden para pruebas.

## Decisiones seguidas

Las propuestas del prompt: D-1 (el nombre, en el aparato), D-3 (el relé sabe cuándo deja de sonar una llamada y si se atendió), D-5 / E-05 (un aviso al empezar una llamada de grupo) y D-6 (pantalla de llamada en Android). Lo que el relé aprende de más está en `docs/protocol/WAKE_SPEC.md` §4, en Ajustes («Qué ve nuestro servidor») y en la propuesta de privacidad.

## Sin verificar

- **Ningún teléfono real**, ni con Google ni con Apple. Tampoco cuánto tarda.
- **En iPhone:** si el aviso vuelve a sonar cada 8 segundos, y si el sistema deja vivo al trabajador un minuto. Si no, suena una vez y se calla con el final.
- **En Android:** las seis hipótesis de la parte 7.4 del prompt. Si Chrome no entrega el aviso como se espera, se dibuja como hasta ahora.
- La app de Android 1.2.0 no está firmada ni subida.
- La app nativa de iPhone no está empezada. Sin ella, un iPhone no suena como un teléfono.

## Límites, dichos

- La primera vez que alguien te escribe no suena con la app cerrada. Es a propósito.
- Los dos tienen que haber abierto esta versión y haberse escrito una vez.
- Lo que lees en el ordenador no quita el aviso del teléfono.
- Tras un día sin red llega un solo aviso de mensajes, el último.
- En Android, contestar pide desbloquear el teléfono.
