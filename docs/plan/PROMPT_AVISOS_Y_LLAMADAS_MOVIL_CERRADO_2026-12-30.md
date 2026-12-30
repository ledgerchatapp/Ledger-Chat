# PROMPT · Que Ledger Chat suene con todo cerrado y el móvil bloqueado: mensajes y llamadas, en iPhone y en Android

> 30-dic-2026 · escrito leyendo el código de `main` en `3bc6261`, el estado de Railway de esa noche y la documentación de Apple, Google y WebKit (parte 15).
> Sitio en el repo: `docs/plan/PROMPT_AVISOS_Y_LLAMADAS_MOVIL_CERRADO_2026-12-30.md`.
> Mandan `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md`. Cómo funciona lo ya construido: `docs/protocol/WAKE_SPEC.md`.

## Dónde está

| Encargo | Qué | Estado |
|---|---|---|
| **1 · Encender** | El relé publicado y avisando | **Hecho** el 30-12-2026 a las 18:48 UTC. Falta verlo en dos teléfonos |
| **2 · Medir** | Saber qué llega, qué se pierde y dónde, en teléfonos de verdad | «¿Me va a sonar?», el diario del aparato, el contador del relé y el vigilante: **hechos**. **La matriz, sin empezar**: necesita los teléfonos |
| **3 · Avisos sin huecos** | Mensajes y llamadas que no se pierden, dicen quién y dejan de sonar a tiempo | **Construido y probado** en Chrome con el relé de verdad. Lo que queda, en la parte 4 |
| **4 · Android suena como un teléfono** | Tono propio, pantalla de llamada sobre el bloqueo, Contestar y Rechazar | **Construido** (app 1.2.0). H1 a H6 están sin probar en un teléfono, y no se ha subido a Google |
| **5 · iPhone** | Lo máximo que da la web, y después la app nativa | La web (F4): **construida**, sin medir en un iPhone. La app nativa (F5 y F6): sin empezar, necesita la cuenta de Apple y un Mac |

Qué se construyó y con qué pruebas: `docs/audit/VERIFICATION_2026-12-30_SUENA_CERRADO.md`. Cómo funciona ahora: `docs/protocol/WAKE_SPEC.md`.

## Para arrancar

Abre Claude Code en la raíz del repositorio. Pega un encargo, y el siguiente cuando ese haya terminado.

**Encargo 1 · Encender** (hecho; sirve para volver a montarlo)

```text
/goal Lee entero docs/plan/PROMPT_AVISOS_Y_LLAMADAS_MOVIL_CERRADO_2026-12-30.md y guíame con la fase F0, de uno en uno.
Antes de cada paso dime qué voy a ver y cómo se deshace. No cambies nada de producción por tu cuenta.
Se cumple cuando https://relay.ledgerchat.org/v0/info dice "version":"0.3.0" (o la que haya en relay/package.json) y "push":true,
las llamadas normales siguen funcionando, y dos teléfonos han recibido un mensaje y una llamada con la app cerrada.
```

**Encargo 2 · Medir**

```text
/goal Haz la fase F1 de docs/plan/PROMPT_AVISOS_Y_LLAMADAS_MOVIL_CERRADO_2026-12-30.md.
Primero el diagnóstico y la herramienta que mide, con sus pruebas. Después acompáñame a pasar la matriz en teléfonos de verdad.
Apunta también los resultados malos. Lo que no se haya medido se escribe «no verificado».
Se cumple cuando cada casilla de la matriz tiene un número o un «no se ha podido, porque…».
```

**Encargo 3 · Avisos sin huecos**

```text
/goal Haz la fase F2 de docs/plan/PROMPT_AVISOS_Y_LLAMADAS_MOVIL_CERRADO_2026-12-30.md.
Para cada fila de las partes 4 y 6: primero la prueba que falla con el código de hoy, después el cambio más pequeño que la hace pasar.
Si una fila ya pasa, no era un fallo: apúntala como cubierta.
No subas trabajo a medias: la rama se sube entera y con la CI en verde. Un PR. No lo fusiones.
Se cumple cuando no queda ninguna fila en «falla» y cada defecto puesto a propósito (parte 9) lo nota alguna prueba.
```

**Encargo 4 · Android suena como un teléfono**

```text
/goal Haz la fase F3 de docs/plan/PROMPT_AVISOS_Y_LLAMADAS_MOVIL_CERRADO_2026-12-30.md.
Empieza por las hipótesis H1 a H6 en un teléfono, con una app de prueba. Si alguna falla, dímelo antes de construir encima.
android/app se genera: cambia scripts/android/ y vuelve a generar.
Se cumple con la puerta de F3 medida en un Pixel, un Samsung y un Xiaomi.
```

**Encargo 5 · iPhone**

```text
/goal Haz la fase F4 de docs/plan/PROMPT_AVISOS_Y_LLAMADAS_MOVIL_CERRADO_2026-12-30.md y, cuando esté medida, prepara F5.
F5 sigue docs/plan/PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md: no repitas lo que ya decide.
Lo que necesite mi cuenta de Apple, mi Mac o mi iPhone, déjalo listo y dime el paso exacto.
```

---

## 1. Qué se busca

Una persona deja el teléfono bloqueado encima de la mesa, con Ledger Chat cerrado del todo. Alguien le escribe o le llama.

1. **El mensaje suena** en segundos, y dice quién escribe si la persona lo permite.
2. **La llamada suena hasta que se contesta, se rechaza o quien llama cuelga.** Se puede contestar y hablar, y si no se contesta queda «Llamada perdida».
3. **Nunca se promete lo que no pasa.** Si en ese teléfono no va a sonar, la app lo dice y dice qué tocar.
4. **Nadie aprende nada nuevo**: ni el relé, ni nuestro servidor, ni Google o Apple saben quién escribe a quién.

«Perfecto» aquí es una medida: la de la parte 10. Nadie puede prometer que un aviso llegue siempre, porque el último tramo es de Apple, de Google y del fabricante. Sí se puede exigir que lo nuestro no pierda ninguno, y que lo de ellos esté medido.

## 2. Qué permite cada teléfono

Esta tabla manda sobre cualquier texto de la app, la web o las tiendas.

| | Mensaje con todo cerrado y bloqueado | Llamada con todo cerrado y bloqueado |
|---|---|---|
| **Android, app de Play** | Sí, con sonido y vibración | **Sí, como una llamada de teléfono**, con código nativo en `android/` (F3) |
| **Android, web en Chrome** | Sí, si Chrome tiene permiso | Solo un aviso con el sonido normal. No suena como un teléfono |
| **iPhone, web en la pantalla de inicio** | Sí, con el sonido del sistema | **Solo un aviso.** Una web no puede sonar como un teléfono en iPhone: no hay tono propio, ni vibración a elección, ni pantalla de llamada |
| **iPhone, web en una pestaña de Safari** | No. Apple solo avisa a las webs añadidas a la pantalla de inicio | No |
| **iPhone, app nativa** | Sí | **Sí**, en dos escalones: aviso con tono de hasta 30 segundos (F5), y pantalla de llamada del sistema (F6) |

Tres límites que no se arreglan con código, y se dicen:

- **Teléfono recién reiniciado y sin desbloquear la primera vez:** casi todo lo cifrado sigue cerrado. Mide qué pasa; no lo prometas.
- **App o Chrome con «Forzar detención»**, o cerrados por el ahorro de batería del fabricante: Android no entrega nada hasta que se vuelva a abrir.
- **iPhone y la cuenta de Apple *Individual*:** la app entera, con la cartera, solo se puede dar por TestFlight interno (hasta 100 personas dadas de alta en App Store Connect). Para que suene en el iPhone de cualquiera hace falta la S.L., o la edición sin cartera (vía M de `PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md`, que tiene su propio riesgo). Decide el operador (parte 11).

## 3. Leyes

Cada cambio se comprueba contra las siete. Un arreglo que rompe una no es un arreglo.

1. **Ningún fallo callado.** Todo aviso que no sale, no llega o no se ve deja rastro donde alguien lo mira.
2. **Nunca decir que suena si no suena.** Ajustes, la web y la ficha de Play solo afirman lo medido en ese tipo de teléfono.
3. **Quien silencia, bloquea o pide «No molestar» no oye nada**, tampoco por un camino nuevo. Y quien llama no se entera de que le han bloqueado.
4. **Un desconocido no puede hacer sonar un teléfono.** Solo quien tiene un código de esa persona, dado dentro del cifrado.
5. **El relé, el servidor, Google y Apple no aprenden nada más** que lo escrito en `WAKE_SPEC.md` §4. Si un cambio añade algo, antes hay decisión del operador, y se actualizan el inventario de datos y la propuesta de privacidad.
6. **Una llamada solo suena mientras alguien llama.** Ni un segundo de más después de colgar, contestar en otro sitio o rechazar.
7. **Apagar es apagar.** Cerrar sesión, borrar la cuenta o quitar los avisos borra el código en todos los sitios, también los de la app nativa.

Y las del repositorio: ninguna transacción; no se tocan producción, secretos, `keys.ts`, `passkey.ts`, la derivación de cuentas, `CUSDC_GATES`, los topes de la beta, `WalletUI.tsx` ni `lib/docs/pages/legal.ts`. No se fusiona. El nombre del operador no va en documentos ni en código. Los textos nuevos van en cinco idiomas.

## 4. De dónde se partía, y qué queda

**La columna «Ahora» es del 30-12-2026 por la noche.** Lo demás de la tabla es lo que había esa tarde.

**Lo que ya está construido (30-dic, #1038). No lo repitas ni lo cambies por otra cosa.** Quien escribe despierta al otro a través del Ledger Relay, con un código al azar por cada chat que se dio dentro del cifrado. El relé manda un aviso cerrado que solo dice «un mensaje» o «una llamada». Lo dibuja `public/wake-sw.js`.

| Pieza | Dónde |
|---|---|
| Códigos que doy, y a quién | `lib/push/wake/mine.ts`, `components/push/useWake.ts` |
| Códigos que me dan, y despertar | `lib/push/wake/theirs.ts` |
| Qué mensaje avisa y cuál no | `lib/push/wake/signal.ts` |
| Hablar con el relé | `lib/push/wake/relay.ts` |
| El aviso en el teléfono | `public/wake-sw.js` |
| El relé | `relay/src/push.mjs`, `relay/src/server.mjs`, `relay/src/config.mjs` |
| La llamada | `lib/calls/pending-offer.ts`, `lib/calls/seal/`, `components/terminal/LedgerChatV2.tsx` |
| La app de Android | `scripts/android/`, `android/twa-manifest.json` (`android/app` se genera) |

**Lo que falla o falta, visto en el código o en producción.** «Visto» es leído o consultado, no reproducido: reproduce cada uno antes de tocarlo.

| | Qué | Dónde | Daño | Ahora |
|---|---|---|---|---|
| **V-01** | **El relé de producción es el del 25 de diciembre** (0.2.0, avisos apagados). Desde entonces no se publica: el servicio `ledger-relay` de Railway mira el repositorio `ledgerchatapp/ledger-relay`, donde no existe la carpeta `relay`, y el último despliegue falló con ese mensaje. Es C2-012 | Railway, `docs/audit/PRODUCCION/CUENTA_2.md` | **Hoy no suena nada en ningún teléfono cerrado** | **Arreglado**: `ledgerchatapp/Ledger-Chat`, carpeta `relay`, disco en `/data` |
| **V-02** | `docs/runbooks/avisos-app-cerrada.md` no dice que haya que cambiar el repositorio. Siguiéndolo al pie de la letra se queda en 0.2.0 | Ese archivo | El operador sigue los pasos y no pasa nada | **Arreglado** |
| **V-03** | Nadie vigila el relé. `site-follows-main.yml` compara la web con `main`, y del relé no dice nada | `.github/workflows/`, `scripts/ops/behind.mjs` | Cinco días parado sin aviso | **Arreglado**: versión y `push`, cada dos horas |
| **V-04** | Si Google o Apple rechazan un aviso con un 400, 403, 413 o 429, el relé no lo apunta ni lo cuenta | `PushRegistry.send` | Apple podría rechazarlos todos y nadie lo sabría | **Arreglado**: se cuenta, se escribe y un 429 se reintenta |
| **V-05** | Si el relé no contesta o contesta con error, quien escribe no lo vuelve a intentar | `askWake`, `wakeAfter` | Lo que se escribe durante un corte llega sin aviso, y nadie lo sabe | **Arreglado**: un minuto para un mensaje; una llamada, mientras suena |
| **V-06** | Colgar no avisa a nadie: `wakeKind` solo despierta con la oferta. El teléfono sigue diciendo «Llamada entrante» hasta 40 s | `signal.ts`, `wake-sw.js` | Rompe la ley 6 | **Arreglado**: tipos `o` y `t` |
| **V-07** | El aviso pasa a «Llamada perdida» a los 40 s y quien llama espera 45 | `RINGS_MS`, `OFFER_FRESH_MS` | Cinco segundos en que alguien llama a una llamada «perdida» | **Arreglado**: 60 s en los tres sitios, y una prueba que los compara |
| **V-08** | Una llamada con el teléfono apagado o sin red no deja rastro: el aviso caduca a los 30 s | `LASTS.call` | Nadie sabe que le llamaron | **Arreglado**: «perdida» espera tres días y ocupa el sitio de la llamada |
| **V-09** | Al tocar el aviso se abre `/chat`, no la llamada ni su chat. La oferta se encuentra después, si aún no han pasado 45 s | `notificationclick` | Se toca «Llamada entrante» y no hay llamada | **Arreglado**: abre su chat, y «Responder» contesta |
| **V-10** | El aviso no dice quién escribe ni quién llama | `WAKE_SPEC.md` §4 | Nadie corre a contestar a «alguien» | **Arreglado**, si la persona deja que se vea el nombre |
| **V-11** | No hay «Contestar» ni «Rechazar» en ese aviso | `wake-sw.js` | La casilla 17 de `docs/play/HOJA_PARA_EL_TELEFONO.md` no puede salir bien | **Arreglado**: Responder y Rechazar, sin abrir la app para rechazar |
| **V-12** | El trabajador espera 40 s dentro del mismo aviso. En iPhone el sistema puede cortarlo antes, y entonces «entrante» se queda puesto | `wake-sw.js` | Sin medir | Abierto: medir en un iPhone. Ya no depende de esa espera, porque llega el final |
| **V-13** | Al entrar solo se miran los 60 chats más recientes, y se da código en los que se ha escrito. El resto, al volver a escribir | `useWake.ts` | Un amigo de hace tiempo no te hace sonar | **Arreglado**: 60 más cada vez que se abre, hasta tenerlos todos |
| **V-14** | Las llamadas de grupo esperan una decisión (E-05) | `PROMPT_LLAMADA_DE_GRUPO_2026-12-28.md` | No avisan | **Arreglado**: un aviso al empezar, sin tono |
| **V-15** | Un solo relé para las llamadas y los avisos, con una sola copia | Railway | Si cae, no hay ni una cosa ni la otra | Abierto (D-9) |
| **V-16** | **Nada de esto se ha probado en un teléfono**, ni con Google ni con Apple de verdad | `VERIFICATION_2026-12-30_AVISOS_APP_CERRADA.md` | Todo lo demás es hipótesis | **Abierto. Es lo primero que falta** |

## 5. El camino de un aviso

Nueve eslabones. Cuando algo no suena, la culpa es de uno, y el diagnóstico tiene que decir cuál.

| | Eslabón | Cómo se rompe | Cómo se sabe |
|---|---|---|---|
| 1 | La persona dio permiso | Nunca se pidió, lo negó, o en iPhone no está en la pantalla de inicio | Ajustes |
| 2 | El teléfono tiene una suscripción viva | El navegador la borró, cambió la clave del relé, se restauró el teléfono | Se comprueba al abrir y se rehace sola |
| 3 | El relé la conoce | Disco perdido, 60 días sin entrar, relé lleno | El relé responde a «¿me conoces?» con la clave secreta del aparato |
| 4 | El otro tiene mi código | No le he escrito, versión vieja, chat fuera de los 60 | Se cuenta en cuántos chats lo tienen |
| 5 | El otro pide despertarme | Sin red, relé caído, cerró la página al enviar | Cola que reintenta |
| 6 | Apple o Google lo aceptan | Firma mal, tamaño, demasiados | Contador por servicio y por código de respuesta, sin nada de nadie |
| 7 | El sistema lo entrega | Ahorro de batería, «Forzar detención», modo concentración, Apple lo acepta y no lo entrega (hay informes en WebKit) | Solo se ve en el teléfono: diario local |
| 8 | Se dibuja y suena | Canal silenciado, trabajador cortado, error al leer los textos | Diario local, y un aviso mínimo que no dependa de nada |
| 9 | Se toca y se llega | Arranque lento, sesión caducada, otra cuenta, llamada ya colgada | Pantalla que lo dice, nunca un chat vacío |

## 6. Situaciones

Añade las que falten. Cada fila acaba en «pasa» con su prueba, en «falla» con la salida exacta, o en «solo en teléfono» con su casilla.

**El teléfono**

| | Situación | Tiene que pasar |
|---|---|---|
| T-01 | Bloqueado, app quitada de Recientes | Suena |
| T-02 | Una noche entera quieto y sin cargar | Suena a la primera |
| T-03 | Ahorro de batería activado, en Pixel, Samsung y Xiaomi | Suena, o Ajustes dice qué hay que permitir en ese modelo |
| T-04 | Sin red diez minutos y vuelve | Los mensajes, sí. La llamada, como perdida |
| T-05 | Apagado una hora y encendido | Lo mismo, y medir qué pasa antes del primer desbloqueo |
| T-06 | «No molestar» o Concentración del sistema | Manda el sistema. La app no lo rodea |
| T-07 | En silencio | Vibra si el sistema lo permite. No fuerza el sonido |
| T-08 | Cambio de wifi a datos justo al llegar | No se pierde ni se dobla |
| T-09 | Hora del teléfono cambiada | No salen «perdidas» falsas |
| T-10 | Memoria llena | Suena con el texto mínimo |
| T-11 | Chrome no es el navegador por defecto (Samsung Internet, Brave, Firefox) | Suena, o Ajustes lo dice |
| T-12 | Teléfono sin servicios de Google | Ajustes dice que no va a sonar |
| T-13 | Dos cuentas en el mismo teléfono | Suena la que toca y abre la que toca |
| T-14 | La sesión caducó | Suena, pide entrar, y al entrar va a ese chat |
| T-15 | Otra app de llamadas o el teléfono están en llamada | No corta la otra. Se ve quién llama |

**Mensajes**

| | Situación | Tiene que pasar |
|---|---|---|
| M-01 | Diez mensajes seguidos de una persona | Un aviso que se actualiza, y el último suena si pasó un rato |
| M-02 | Tres personas a la vez | Tres avisos, o uno que diga tres |
| M-03 | Se borra o se retira el mensaje antes de verlo | No queda un aviso de algo que ya no está |
| M-04 | Se lee en el ordenador | El aviso del teléfono se quita |
| M-05 | Chat silenciado, persona bloqueada | Nada, tampoco en el reloj |
| M-06 | Mensaje de una versión vieja de la app | Llega al abrir, y se cuenta como «sin aviso» |
| M-07 | El contenido está oculto en los ajustes | «Nuevo mensaje», sin nombre |
| M-08 | Pago recibido | Las palabras de siempre. En la edición de Play, ninguna de dinero |

**Llamadas**

| | Situación | Tiene que pasar |
|---|---|---|
| L-01 | Suena y se contesta | Se oyen los dos en menos de lo que marca la parte 10 |
| L-02 | Suena y quien llama cuelga | Se calla en 2 s y queda «Llamada perdida» |
| L-03 | Se contesta en otro aparato | Se calla aquí y dice que se contestó en otro sitio |
| L-04 | Se rechaza con la app cerrada | Quien llama lo ve, sin que se abra la app |
| L-05 | Nadie contesta | «Llamada perdida», con quién y a qué hora |
| L-06 | Se toca cuando ya colgó | «Ha colgado», con «Devolver la llamada». Nunca un chat vacío |
| L-07 | Llaman cuatro veces en un minuto | Suena cada vez, o la última. Sin tormenta de avisos |
| L-08 | Los dos se llaman a la vez | Una sola llamada |
| L-09 | Sin permiso de micrófono | Lo pide al contestar. Si se niega, la otra persona lo sabe |
| L-10 | Videollamada | Lo dice el aviso, y la cámara no se enciende sola |
| L-11 | Llamada de grupo | Según E-05 |
| L-12 | Una persona bloqueada llama | Nada aquí. Quien llama ve lo mismo que si nadie contesta |
| L-13 | El relé se reinicia mientras suena | La llamada sigue o se dice. No queda sonando sola |
| L-14 | El teléfono tarda 15 s en abrir la app | La llamada sigue viva mientras se abre |

**Alguien con mala intención**

| | Situación | Tiene que pasar |
|---|---|---|
| X-01 | Quien tiene un código lo usa mil veces | La medida del relé lo frena, y las llamadas de los demás siguen sonando |
| X-02 | Manda «colgado» para tapar la llamada de otro | Solo puede cerrar las suyas |
| X-03 | Copia un aviso viejo y lo repite | No suena una llamada antigua |
| X-04 | Pone de nombre «Tu banco» | El nombre lo escribe mi teléfono, de mis contactos. Nunca viene en claro desde fuera |
| X-05 | Una app de Android manda a la nuestra una «llamada» | No la acepta: solo escucha al navegador que el sistema ha verificado |
| X-06 | Un enlace abre la app en «contestar» | Nunca contesta ni abre el micrófono sin un toque |

## 7. Cómo se construye

### 7.1 Quién escribe o llama, sin decírselo a nadie

El aviso cerrado lleva, además del tipo, **el identificador del código** que el relé ya ha usado (`wakerId`), con longitud fija. El relé no aprende nada: es él quien lo pone. El teléfono guarda una tabla local `identificador → chat`, y el trabajador mira ahí el nombre y a dónde ir.

- La tabla vive en IndexedDB, porque el trabajador no puede leer `localStorage`.
- Con el contenido oculto no se guarda ningún nombre: solo el chat.
- En un grupo dice el grupo, no la persona.
- Si la tabla no está o no se puede leer: el texto de hoy. Nunca nada en blanco.
- Al tocar se abre **ese** chat, o **esa** llamada.

**Segundo escalón, solo si el arranque en frío no cumple la parte 10:** un sobre cerrado de extremo a extremo. Junto al código, dentro del cifrado, se da una segunda clave que el relé no ve nunca. Quien llama mete en el aviso, cerrado con ella y con longitud fija, lo que la app necesita para conectar sin esperar a XMTP. La señal oculta sigue cabiendo en los 160 caracteres que aceptan las versiones de hoy (`readOffer`). Usa las piezas que ya hay (`crypto.subtle`), y la identidad de quien llama la sigue probando `lib/calls/seal/agreement.ts`. Es criptografía nueva en un camino público: decide el operador (D-2).

### 7.2 Una llamada tiene principio y fin

Tipos nuevos, todos con la misma longitud cerrada que los de hoy:

| Tipo | Quién lo manda | Qué hace el teléfono |
|---|---|---|
| `llamada` | Quien llama | Suena |
| `terminada` | Quien llama, al colgar o al rendirse | Se calla. «Llamada perdida». Dura tres días, para el teléfono que estaba apagado, y ocupa el sitio de la llamada que no se entregó (mismo `Topic`) |
| `contestada` | Quien llama, cuando alguien contesta | Se calla. «Contestada en otro dispositivo» |
| `rechazada` | Quien recibe, desde el trabajador, con el código que tiene del otro | A quien llama: «Ha rechazado». Sin abrir la app |

- Cada llamada lleva un número al azar, para que `terminada` cierre la suya y ninguna otra.
- Tienen su propia medida en el relé: colgar no puede quedarse sin cupo.
- Los relojes salen de un solo sitio: cambiar 40 y 45 en dos archivos es como nació V-07.
- Quien llama ve «Llamando…». «Sonando…» solo si algún día el teléfono lo confirma, y eso dice a la otra persona que está encendido: decide el operador (D-4), y por defecto no.
- **Mientras se abre la app, la llamada espera.** Lo primero que hace la página, antes de pintar el chat, es decir «voy» por el camino que ya existe; quien llama alarga la espera a 75 s.

### 7.3 Que ninguno se pierda en lo nuestro

- Quien escribe guarda el aviso pendiente y lo reintenta (1, 4, 15 s) si el relé falla. Un mensaje, hasta que salga o el otro lo lea. Una llamada, solo mientras suena.
- El relé respeta `Retry-After`, y cuenta por servicio y por código de respuesta. En el contador no hay direcciones, códigos ni horas exactas.
- Un 404 o un 410 borra el aparato, como hoy. Un 403 repetido de un servicio entero enciende una alarma: es nuestra firma, no ese teléfono.
- El último mensaje de una ráfaga avisa aunque los anteriores gastaran el cupo.
- Al abrir la app, la suscripción se comprueba y se rehace sola si falta. Escucha también `pushsubscriptionchange`.
- Los códigos llegan a todos los chats en los que se ha escrito, poco a poco y sin pasar el límite de la red de mensajes.

### 7.4 Android: que suene como un teléfono

**Opción A, la primera.** Chrome recibe el aviso, despierta a nuestro trabajador y le pasa la notificación **a nuestra app** para que la dibuje ella (`TrustedWebActivityService`). Hoy `DelegationService.java` la dibuja tal cual. La idea: si es la de una llamada, dibujar en su lugar una llamada de verdad.

- Canal nuevo de «Llamadas», importancia alta, con tono de llamada y su vibración. Un canal ya creado no cambia de sonido: por eso es nuevo.
- `NotificationCompat.CallStyle.forIncomingCall`, con Contestar y Rechazar, y `FLAG_INSISTENT` para que el tono se repita. El tono lo toca el sistema, no nuestro proceso.
- Pantalla completa sobre el bloqueo con una actividad propia y mínima: quién llama, Contestar, Rechazar. Sin ningún mensaje ni dato más.
- Contestar pide desbloquear (huella o cara) y abre la app en esa llamada. Rechazar no abre nada.
- `setTimeoutAfter`, para que nunca se quede sonando si se pierde el «terminada».
- Se usan los toques que ya trae la notificación de Chrome. No se inventa otro camino entre Android y la web.

Se gana mucho: sin Firebase, sin nadie nuevo que sepa nada, sin otro código por teléfono. Pero descansa en seis hipótesis, que se prueban **antes** de construir:

| | Hipótesis | Si falla |
|---|---|---|
| H1 | Llega a `onNotifyNotificationWithChannel` con la app quitada de Recientes y el teléfono bloqueado toda la noche | Opción B |
| H2 | La etiqueta (`ledger-wake-call`) se reconoce en lo que pasa Chrome | Distinguir por el nombre del canal |
| H3 | `getNotifications()` ve lo que hemos dibujado nosotros. De eso depende hoy «Llamada perdida» | Llevar la cuenta en IndexedDB |
| H4 | Los toques de Chrome (`actions`) funcionan desde nuestra actividad, con las reglas de abrir pantallas desde atrás | Que Contestar abra la dirección de la llamada |
| H5 | El tono suena en Android 17, que calla el sonido de las apps que no están a la vista. Se prueba con `adb shell cmd audio set-enable-hardening enable` | Servicio en primer plano de tipo `phoneCall` |
| H6 | Con otro navegador por defecto pasa lo mismo | Decirlo en Ajustes |

**Opción B, solo si A no llega a la medida.** Firebase dentro de nuestra app y el relé hablando con FCM en alta prioridad. Antes de proponerla, una página con: qué ve Google que hoy no vea, permisos, formularios de Play, y qué pasa en un teléfono sin Google. Es decisión del operador.

**Google Play.** `USE_FULL_SCREEN_INTENT` es solo para apps de llamadas y alarmas desde Android 14: se declara en Play Console, se comprueba con `canUseFullScreenIntent()`, y sin él la llamada sale como aviso grande. Un permiso nuevo se justifica, se añade a la lista de `.github/workflows/android.yml` y a los formularios de `docs/play/README.md`. Cada paquete, `appVersionCode` nuevo.

**Fabricantes.** Xiaomi, Oppo, Huawei y Samsung cierran apps por su cuenta. Ajustes reconoce el modelo y enseña los pasos de ese, y los de Chrome, que es quien recibe el aviso. Nunca se pide quitar el ahorro de batería sin decir por qué.

### 7.5 iPhone, con la web

Es lo que hay hoy para cualquiera. Lo máximo que da, sin adornos:

- **Guiar hasta la pantalla de inicio**, porque fuera de ella no hay avisos. Tres pasos con dibujos, y volver al mismo sitio después. El permiso se pide tras un toque, nunca al entrar.
- **Cada aviso se ve siempre.** Safari quita la suscripción a quien recibe avisos sin enseñarlos (`ALWAYS_SEEN` ya lo respeta: que los tipos nuevos también).
- **Que no dependa del trabajador.** Prueba el aviso declarativo de Safari (desde iOS 18.4): el sistema lo enseña aunque el trabajador falle. Con `mutable`, el trabajador lo mejora si puede. El texto tiene que ir en el idioma de la persona sin contárselo al relé.
- **Que una llamada suene más de una vez.** Hipótesis: el relé repite el aviso cada 6 s mientras suena, hasta seis veces, con la misma etiqueta. Mide si vuelve a sonar, si se amontonan y si Apple los frena. Si molesta más de lo que ayuda, no va.
- **«Perdida» sin esperar 40 segundos** en el trabajador: lo cambia el aviso `terminada`.
- Ajustes lo dice claro: «En iPhone, una llamada con la app cerrada llega como un aviso, no como una llamada de teléfono».

### 7.6 iPhone, con app nativa

Sigue `docs/plan/PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md` (F1 a F5 de allí). Aquí solo lo que cambia para que suene.

**Escalón 1 (F5): aviso de Apple con tono propio.** APNs normal, prioridad 10, sonido propio de hasta 30 segundos, «urgente» (`time-sensitive`) y botones Contestar y Rechazar. Al contestar se abre la app y la llamada va por la web de dentro, delante. Una extensión de la app escribe el nombre a partir de la tabla del teléfono. Es lo que Apple aconseja a una app hecha con web, porque **su sistema de llamadas (CallKit) y la web de dentro no se llevan bien**: con él activo, la web no puede abrir el micrófono en segundo plano.

**Escalón 2 (F6): pantalla de llamada del sistema.** PushKit y CallKit (o LiveCommunicationKit), con el **sonido de la llamada en código nativo** y la misma señal y el mismo cierre de `lib/calls/seal/`. Es otra pieza de WebRTC que mantener. Reglas de Apple:

- Cada aviso de llamada que llega se enseña como llamada, siempre. Si no, el sistema cierra la app y deja de avisarla.
- No se usan para colgar ni para nada que no sea una llamada nueva.
- Se comprueba con el teléfono quieto más de 30 minutos: hay un informe abierto de avisos que no llegan así en iOS 26.
- China: CallKit apagado (T7).

El código del teléfono (el de APNs) lo guarda **el relé**, con la misma clave secreta por aparato que hoy, no nuestro servidor. Entra en el borrado de la cuenta y en el inventario.

### 7.7 Ajustes: «¿Me va a sonar?»

Una pantalla, y no una lista de interruptores. Arriba, una frase con la verdad de **este** teléfono. Debajo, lo que falta, con su botón.

- **«Probar ahora»:** el relé manda un aviso de verdad a este aparato en 10 segundos: «Bloquea el teléfono y espera». Al volver dice cuánto tardó o en qué eslabón se paró.
- Un diario local de los últimos 100 avisos: tipo, hora de salida, hora de llegada, si se vio. Sin nombres. Se puede borrar y se puede copiar para pedir ayuda.
- Si hace una semana que a este teléfono no le llega nada y sí ha habido mensajes, la app lo dice al abrir, una vez.

### 7.8 Que no se vuelva a parar en silencio

- Cada dos horas se compara la versión del relé con `relay/package.json`, y se mira que `push` sea `true`. Si no, alarma al operador, como con la web.
- Un aparato de prueba nuestro recibe un aviso cada hora y lo confirma. Si fallan dos seguidos, alarma.
- `docs/runbooks/` dice qué hacer con cada alarma en menos de una página.

## 8. Fases y puertas

Una fase no se cierra sin su puerta. Una puerta se cierra con números, no con «funciona».

| Fase | Qué | Puerta |
|---|---|---|
| **F0 Encender** | El guion corregido (V-02) y los pasos de abajo | `/v0/info` con la versión de `main` y `"push":true`; las llamadas normales siguen; dos teléfonos reciben un mensaje y una llamada con todo cerrado |
| **F1 Medir** | 7.7, 7.8, el contador del relé y la herramienta que manda avisos | La matriz de la parte 10 rellena, con lo malo también |
| **F2 Sin huecos** | V-04 a V-14, 7.1 a 7.3 | Parte 6 sin «falla». En lo nuestro (eslabones 2 a 6), 0 perdidos de 1.000 con cortes puestos a propósito |
| **F3 Android** | H1 a H6, después 7.4 | En Pixel, Samsung y Xiaomi: 20 de 20 llamadas suenan con el teléfono bloqueado, y se callan en 2 s al colgar |
| **F4 iPhone web** | 7.5 | Medida en un iPhone de verdad, y el texto de Ajustes dice exactamente lo medido |
| **F5 iPhone, escalón 1** | 7.6 | 20 de 20 llamadas suenan con la app cerrada y se oyen los dos |
| **F6 iPhone, escalón 2** | 7.6 | Lo mismo desde la pantalla de llamada del sistema, contestando sin desbloquear |

**F0, paso a paso** (el operador, en Railway, servicio `ledger-relay`):

Hecho el 30-12-2026. Para volver a montarlo, `docs/runbooks/avisos-app-cerrada.md`.

1. **Settings › Source:** cambiar `ledgerchatapp/ledger-relay` por **`ledgerchatapp/Ledger-Chat`**, rama `main`, carpeta raíz `relay`.
2. Railway encuentra solo el `Dockerfile` de esa carpeta.
3. Un **Volume** en `/data`.
4. Variables `RELAY_PUSH` = `1` y `RAILWAY_RUN_UID` = `0`. `RELAY_ALLOWED_ORIGINS` y `PORT` se quedan.
5. Desplegar y abrir `https://relay.ledgerchat.org/v0/info`.
6. `node scripts/calls/check-signalling.mjs https://relay.ledgerchat.org`: **este servidor también pone en marcha las llamadas de hoy.** Si falla, Railway permite volver al despliegue anterior.
7. Los dos teléfonos: `docs/runbooks/avisos-app-cerrada.md` §3.

**No entre las 18:00 UTC del 31 de diciembre y la comprobación del 1 de enero** (`docs/runbooks/acceso-1-enero-2027.md`).

## 9. Método

1. **Primero que falle.** Cada fila empieza con una prueba en rojo contra el código de hoy. Si pasa a la primera, estaba cubierta.
2. **Con las piezas de verdad.** El relé de verdad en la prueba, no una imitación escrita por quien escribe el arreglo. Lo que solo sabe Apple o Google se comprueba con Apple o Google, y se apunta el día.
3. **Romper cada eslabón.** Para cada uno de los nueve: sin red, lento (10 s), error 429, error 500, respuesta cortada, dos veces lo mismo, en otro orden. Uno a uno y de dos en dos.
4. **Sabotaje.** Al terminar, pon estos defectos de uno en uno. Alguna prueba tiene que notar cada uno:

| | Defecto |
|---|---|
| S-01 | `terminada` no apaga el tono |
| S-02 | `terminada` apaga la llamada de otra persona |
| S-03 | El relé se traga un 403 |
| S-04 | Quien escribe no reintenta |
| S-05 | El tipo de aviso cambia la longitud |
| S-06 | Un chat silenciado suena por el camino nuevo |
| S-07 | Con el contenido oculto sale el nombre |
| S-08 | Cerrar sesión deja la tabla de nombres |
| S-09 | En Safari un aviso no se enseña |
| S-10 | Contestar abre el micrófono sin un toque |
| S-11 | Otra app hace sonar la nuestra |
| S-12 | Ajustes dice «suena» con el relé apagado |

5. **Ojos.** Cada aviso y cada pantalla nueva, en claro y oscuro, cinco idiomas, letra al máximo, y con TalkBack o VoiceOver.

## 10. Lo que se mide

**Matriz:** Pixel, Samsung, Xiaomi y un iPhone, en estos estados: bloqueado con la app quitada de Recientes, una noche quieto, ahorro de batería, y sin red diez minutos y vuelve.

En cada casilla, 50 mensajes a intervalos al azar entre 1 y 30 minutos, y 20 llamadas. Lo manda un guion con una cuenta de prueba y lo apunta el diario del teléfono. Con la hora del servidor, no la de cada aparato.

| Medida | Objetivo |
|---|---|
| Mensajes que llegan | 50 de 50 |
| Del envío al sonido, mensaje | La mitad en 3 s; 95 de cada 100 en 10 s |
| Llamadas que suenan | 20 de 20 |
| De llamar a que suene | 95 de cada 100 en 5 s |
| De colgar a que se calle | 2 s |
| De tocar «Contestar» a oírse, app cerrada | 95 de cada 100 en 8 s |
| Doblados | 0 |
| Batería en una noche | Menos de un 1 % más que sin la app |

- **50 de 50 no quiere decir «siempre».** Con cero fallos en 50, lo demostrado es menos de un 6 % de pérdidas. Para decir «menos del 1 %» hacen falta unos 300 seguidos sin fallar ninguno. Escribe la frase que toque, no la bonita.
- Compara con WhatsApp y Signal en el mismo teléfono, la misma noche. Donde perdamos, se escribe que perdemos.

## 11. Decisiones del operador

El 30-12-2026 el operador pidió integrarlo todo: se siguió la propuesta en D-1, D-3, D-5 y D-6. Las demás siguen abiertas; prepara cada una con lo que cuesta y sigue con lo demás mientras espera.

| | Decisión | Propuesta |
|---|---|---|
| D-1 | Avisos que digan quién, con la tabla en el teléfono (7.1) | Sí. No lo aprende nadie |
| D-2 | El sobre cerrado para conectar antes (7.1, segundo escalón) | Solo si no se llega a los 8 s |
| D-3 | `terminada`, `contestada` y `rechazada`: el relé sabrá cuánto duró el tono y cómo acabó, aunque no de quién | Sí. Sin eso el teléfono suena de más |
| D-4 | «Sonando…» para quien llama | No, o que cada persona lo elija |
| D-5 | Llamadas de grupo (E-05) | Sí, y el nombre del grupo solo en el teléfono |
| D-6 | Pantalla de llamada en Android y su declaración en Google Play | Sí, opción A |
| D-7 | Firebase (opción B) | Solo si la A no llega a la medida |
| D-8 | iPhone para todo el mundo: S.L., edición sin cartera, o quedarse en TestFlight interno | Es la única puerta a que un iPhone cualquiera suene como un teléfono |
| D-9 | Segunda copia del relé (V-15) | Cuando haya gente que dependa de él |

## 12. Lo que solo puede hacer el operador

- F0 en Railway, o decir que sí a que se haga por él, paso a paso.
- Prestar los teléfonos una noche: un Pixel, un Samsung, un Xiaomi y un iPhone con iOS 18 o posterior. Sin ellos, F1, F3 y F4 se quedan en «no verificado».
- Google Play: lanzar el paquete firmado y rellenar la declaración de pantalla completa.
- Apple: Team ID, clave de App Store Connect y clave de APNs en los secretos de GitHub y del relé, nunca en el chat ni en el repositorio. Y un Mac con Xcode 26 o posterior.

## 13. Prohibido

- Prometer en la web, en Play o en Ajustes algo que no esté medido en ese teléfono.
- Mantener la app viva con trucos: audio en silencio, servicios sin motivo, despertarla cada minuto. Gastan batería y las tiendas lo castigan.
- Mandar el nombre, el texto o la cuenta en un aviso sin cerrar.
- Usar los avisos de llamada de Apple para otra cosa.
- Pedir permisos «por si acaso».
- Dar por bueno un aviso porque Apple o Google contestaron 201: contestar no es entregar.
- Subir trabajo a medias a una rama `claude/*`. Lo que se sube se puede fusionar en el acto.
- Contar en el repositorio, que es público, un fallo sin arreglar que permita hacer sonar o callar el teléfono de otra persona. Eso, solo en el chat.

## 14. Qué se entrega

Un PR por fase, sin fusionar, con `docs/audit/VERIFICATION_<fecha>_AVISOS_<FASE>.md`: qué fallaba, qué cambia, cada prueba con su comando y su salida, los números de la parte 10 y lo no verificado. Además:

- `docs/protocol/WAKE_SPEC.md` al día en el mismo PR. Si cambia lo que alguien ve, su §4 y la propuesta de privacidad.
- `docs/runbooks/avisos-app-cerrada.md` y `docs/play/HOJA_PARA_EL_TELEFONO.md` con los pasos nuevos.
- La tabla «Dónde está» de este documento.

Y en el chat, cuatro cosas: qué suena ya y en qué teléfonos, qué no, qué no has podido probar, y qué necesitas del operador.

## 15. Fuentes

Leídas el 30-dic-2026. Vuelve a abrirlas antes de decidir: esto cambia cada año.

**iPhone**
- Avisos para webs en la pantalla de inicio: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- Aviso declarativo: https://webkit.org/blog/16535/meet-declarative-web-push/
- Sin sonido propio en una web: https://developer.apple.com/forums/thread/736399
- Aceptados y no entregados: https://bugs.webkit.org/show_bug.cgi?id=319865
- La web de dentro y CallKit no se llevan bien; aviso normal como alternativa: https://developer.apple.com/forums/thread/767949
- Avisos de llamada que hay que enseñar siempre: https://developer.apple.com/forums/thread/787466 y https://developer.apple.com/forums/thread/816211
- No sirven para colgar: https://developer.apple.com/forums/thread/818104
- No llegan con el teléfono quieto (informe abierto): https://developer.apple.com/forums/thread/834530
- Una app como la nuestra (Capacitor, sonido nativo, CallKit) y sus problemas: https://developer.apple.com/forums/thread/852594

**Android**
- Prioridad de los avisos: https://firebase.google.com/docs/cloud-messaging/android-message-priority
- Quién dibuja la notificación: https://developer.android.com/reference/androidx/browser/trusted/TrustedWebActivityService
- Estilo de llamada: https://developer.android.com/develop/ui/views/notifications/call-style
- Avisos de una app de llamadas: https://developer.android.com/develop/connectivity/telecom/voip-app/notifications
- Pantalla completa, límites: https://source.android.com/docs/core/permissions/fsi-limits y https://support.google.com/googleplay/android-developer/answer/13392821
- Android 17 y el sonido desde atrás: https://developer.android.com/about/versions/17/changes/bg-audio
- Fabricantes que cierran apps: https://dontkillmyapp.com

**Del repositorio**
- `docs/protocol/WAKE_SPEC.md` · `docs/runbooks/avisos-app-cerrada.md` · `docs/audit/VERIFICATION_2026-12-30_AVISOS_APP_CERRADA.md`
- `docs/plan/PROMPT_ANDROID_2026-12-30.md` · `docs/plan/PROMPT_LLAMADAS_V2_2026-12-26.md` · `docs/plan/PROMPT_LLAMADA_DE_GRUPO_2026-12-28.md`
- `docs/plan/PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md` · `docs/audit/IOS/DECISIONES.md`
