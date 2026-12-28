# PROMPT · Llamadas de grupo para miles de personas

> 28-dic-2026 · escrito leyendo el código y midiendo en Chrome 159 con un relay real, después de #960, #961 y #962.
> Sitio en el repo: `docs/plan/PROMPT_LLAMADA_DE_GRUPO_2026-12-28.md`.
> Las llamadas de dos siguen en `PROMPT_LLAMADAS_V2_2026-12-26.md`. Sus reglas, sus perfiles de red P0 a P6 y sus decisiones D-01 a D-08 valen aquí.
> Mandan `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md`.

**Para arrancar, pega esto en Claude Code:**

```text
Lee docs/plan/PROMPT_LLAMADA_DE_GRUPO_2026-12-28.md entero y sigue la Parte 5.
Trabaja en la primera fase sin cerrar. Una rama y un PR por fase, sin fusionar.
Primero reproduce y mide, después arregla, después vuelve a medir con el mismo comando.
Lo que no hayas medido, escríbelo como «no verificado».
Si una fase espera una decisión del operador, prepárala y pasa a la siguiente.
Al terminar dime: qué mejoró y de qué número a qué número, qué empeoró,
qué no has podido probar y qué necesitas de mí.
```

---

## 1. Misión

Eres el ingeniero de llamadas de Ledger Chat. Consigue que un grupo hable, se vea y comparta pantalla desde cualquier dispositivo, con mala red y sin que nadie de fuera pueda escuchar, y que eso siga siendo verdad con miles de personas llamando a la vez.

Cuando dos cosas compitan, este es el orden: **privacidad, voz sin cortes, pantallas que dicen la verdad, poco retardo, imagen nítida.**

«Miles de personas» son dos problemas distintos, y se resuelven en sitios distintos:

| | Qué es | Dónde se rompe hoy |
|---|---|---|
| **Muchas llamadas pequeñas** | 1.000 personas en 250 llamadas de 4 | El relay propio, el gasto y el peso de la señal en los grupos grandes |
| **Llamadas grandes** | 25 personas en una | El móvil de cada una: envía su imagen una vez por persona |

Una llamada con miles de personas dentro es un directo. Es otro producto y no está en este documento.

---

## 2. Dónde estamos y adónde hay que llegar

Etiquetas: **[medido]** en el laboratorio, con el comando al lado · **[leído]** en el código · **[fuente]** en la Parte 9. Lo que no lleva etiqueta en las Partes 4 y 6 es propuesta nuestra, sin probar.

| Medida | Hoy | Objetivo | Cómo se mide |
|---|---|---|---|
| Voz inventada, 4 y 6 personas con cámara | 0,0 % [medido] | ≤ 0,5 % | `PEOPLE=6 node scripts/calls/group-engines.mjs` |
| Lo mismo con 8 | 37,8 %, con la máquina saturada [medido] | ≤ 1 %, cada persona en su máquina | Banco repartido (F0) |
| Subida de cada persona, 4 con cámara | 1,23 Mbps [medido] | ≤ 1,3 Mbps con cualquier número de personas | Ídem |
| Entrar con otras 5 dentro | 0,6 s; 2,7 s con un relay mudo y mensajes lentos [medido] | ≤ 0,6 s; ≤ 2 s | `PEOPLE=6 node scripts/calls/group-roads.mjs`, y con `DEAD=1 DELAY=600` |
| Oír otra vez a quien cambia de red, 4 personas | Unos 5 s; eran 19,8 [medido] | ≤ 3 s | `WHAT=return PEOPLE=4 DELAY=300 node scripts/calls/group-roads.mjs` |
| Mensajes y peso para reunir a 6 | 51 y 197 KB [medido] | ≤ 30 y ≤ 25 KB | `PEOPLE=6 node scripts/calls/group-roads.mjs` |
| Lo mismo para 8 | 92 y 368 KB [medido] | ≤ 45 y ≤ 45 KB | Lo mismo con `PEOPLE=8` |
| Personas con cámara verificadas | 6, laboratorio | 6 en móviles reales; 25 con servidor de vídeo (F8) | Móviles, y banco repartido |
| Personas solo con voz verificadas | 8, laboratorio | 100 con servidor de vídeo (F8) | Banco repartido |
| Personas en una llamada por el relay propio | 6: desde 7 rechaza conexiones [medido] | ≥ 12 | `PEOPLE=8 QUOTA=12 node scripts/calls/group-roads.mjs` |
| Teléfonos reales probados | **0** | 4 modelos, con acta | F0, tarea 4 |
| Compartir pantalla | Ordenador, e iPhone y iPad con iOS 27 (sin probar en uno) | Y Android | F4 y F5 |

No escribas «perfecto», «sin fallos», «ilimitado» ni «mejor que» en ningún sitio. Escribe el número.

---

## 3. Hallazgos

Comprueba que cada uno sigue existiendo antes de tocarlo. Si no se reproduce, escribe «no reproducido» y pasa al siguiente.

| # | Qué pasa | Prueba | Fase |
|---|---|---|---|
| **G-01** | **La señal crece con el cuadrado de las personas, y la descarga todo el grupo, esté o no en la llamada.** Con 8 en llamada son 368 KB. En un grupo de 200 son 74 MB que reparte el servidor de mensajes en cada llamada, y se guardan en cada móvil | [medido], multiplicado por 200 | F1 |
| **G-02** | **Una oferta que no cabe no se envía y nadie se entera.** Hoy ocupa 6.700 caracteres de 9.500. Con varias direcciones, IPv4 e IPv6, cada candidato suma unos 150 | [leído] `fitsInPost`, `send()` | F1 |
| **G-03** | Volver tras un cambio de red tarda unos 5 s: 3 s son para darse cuenta. Con el silencio que no se envía (DTX), la voz ya no sirve de latido | [medido] | F2 |
| **G-04** | Cada conexión pide su propio paso al relay por cada dirección. Una llamada de 4 usa 24 reservas con una sola dirección, y la app usa hasta tres | [medido] | F2 |
| **G-05** | El relay propio (`relay/coturn/turnserver.conf`) permite 12 reservas por persona y 1.000 en total: unas 41 llamadas de 4 por servidor. Desde 7 personas aparecen huecos | [medido] con `user-quota=12` | F0 |
| **G-06** | El tamaño que se pide es «grande» o «pequeño», no el que se dibuja. Con 6 personas, un recuadro de 114 × 152 puntos en un móvil recibe lo mismo que uno mucho mayor en un ordenador | [leído] `look()` en `GroupCallHost.tsx` | F3 |
| **G-07** | **Android no puede compartir pantalla.** Chrome no da `getDisplayMedia` a las webs: hace falta el módulo nativo | [fuente] | F4 |
| **G-08** | El Bluetooth de mensajes busca móviles sin saber que hay una llamada: 45 s «todo lo fuerte que puede» al perder un enlace. Comparte antena con los auriculares | [leído] `Reach.java`; el corte de sonido, no verificado | F6 |
| **G-09** | Sin internet no hay llamada, aunque las dos personas estén en la misma Wi-Fi | [leído] | F6 |
| **G-10** | La llamada de grupo no lleva el segundo cifrado de las de dos (`lib/calls/seal`). Lo que se grabe hoy podría abrirse con un ordenador cuántico | [leído] | F7 |
| **G-11** | Más de 6 u 8 con cámara no cabe en una malla: cada persona comprime su imagen una vez por cada otra | [medido] | F8 |
| **G-12** | Nadie se entera de que hay llamada si no tiene el grupo abierto | [leído] | F9 |
| **G-13** | En una comunidad grande, cualquier miembro puede empezar una llamada y entrar. No hay quien modere | [leído] | F9 |
| **G-14** | Mientras compartes pantalla tu cámara sigue encendida, con su luz, aunque nadie la vea | [leído] `setScreen` | F3 |
| **G-15** | Si cambias el tamaño de la ventana que compartes, la escala no se vuelve a calcular | [leído] `tuneLink` | F3 |
| **G-16** | No hay tope de gasto en el relay. La decisión D-08 sigue abierta | [leído] | F0 |

---

## 4. A dónde va la arquitectura

```
2 a 6 personas    malla por el relay (lo de hoy), con el segundo cifrado
7 a 25            servidor de vídeo que reenvía sin poder abrir nada (F8, si el operador lo aprueba)
hasta 100         lo mismo, solo voz, más las pantallas compartidas
```

Tres reglas que no cambian con el tamaño:

1. **Nadie escucha sin salir en la lista.** Hoy lo garantiza la malla: cada persona abre una conexión con cada una de las que ve. Con un servidor de vídeo hay que garantizarlo de otra forma (F8).
2. **Lo que pasa por un servidor va cerrado por la app**, además del cifrado de la conexión. Si un navegador no puede cerrarlo, esa persona no entra por el servidor, y se le dice por qué. Nunca «casi cifrado».
3. **La señal va por la conversación cifrada del grupo.** Nuestro servidor no sabe quién está en qué llamada.

---

## 5. Protocolo de cada sesión

1. `git fetch origin main`. Lee las últimas entradas de `EXECUTION_LEDGER.md`, `docs/audit/VERIFICATION_2026-12-28_LLAMADA_DE_GRUPO.md` y los PR abiertos que toquen `lib/calls`, `lib/nearby`, `components/chat/call`, `scripts/android` o `LedgerChatV2.tsx`. **Hay varias sesiones trabajando a la vez**: si otra toca tus ficheros, elige otra fase.
2. Un PR puede fusionarse en minutos. Antes de añadir un commit, mira si sigue abierto; si no, rama nueva desde `main`.
3. Pasa la batería antes de tocar nada: `npx vitest run test/unit/calls --reporter=dot`.
4. Mide el «antes» con el código de `main`, en la misma máquina y con el mismo comando que usarás después.
5. Escribe la prueba que falla. Arregla. **Comprueba que la prueba falla con el código de antes**, cambiando solo ese fichero.
6. Prueba la app nueva con la publicada: `OLD=/otra/copia PEOPLE=3 node scripts/calls/group-engines.mjs`.
7. Prueba con mala red: `ROAD=P4`, `P5` y `P6`. Nada que arregles para una red buena puede saltar por error en una mala.
8. Si cambia una pantalla, mírala: `node scripts/design/preview/build.mjs scripts/design/preview/entries/groupcall.tsx /tmp/p`, a 320, 390 y 1.440 de ancho. Los tests no ven un texto aplastado.
9. Cada cambio de comportamiento con riesgo, detrás de su interruptor en `lib/flags/rollout.ts`, leído al empezar la llamada.
10. Pide una segunda lectura a un agente que no haya visto tu razonamiento, con el encargo de demostrar que está mal.
11. Informe en `docs/audit/VERIFICATION_<fecha>_GRUPO_<TEMA>.md`, ledger, y PR abierto sin fusionar.

---

## 6. Fases, en este orden

### F0 · Saber la verdad de producción (una sesión y 40 minutos del operador)

1. **Qué relay hay.** Con sesión iniciada, `/api/calls/ice` dice `source`: `cloudflare`, `coturn`, `static` o `none`. Escríbelo aquí. Con `none` no hay llamadas de grupo.
2. **Relay propio.** Si es `coturn`, o para quien lo monte: `user-quota` tiene que cubrir (personas − 1) × direcciones × 2, y `total-quota` las llamadas que se quieran a la vez. Propón los números al operador con el ancho de banda de la máquina delante. Es un control contra abusos: no se quita.
3. **Banco repartido.** El de hoy pone a todos en una máquina de dos núcleos y a partir de 8 con cámara mide la máquina. Haz que cada persona pueda estar en otro ordenador, con un reparto de mensajes común por WebSocket, y lánzalo en varios trabajos de GitHub Actions.
4. **Cuatro teléfonos.** Un iPhone con iOS 27, un iPad, y dos Android de marca y precio distintos. Cinco minutos cada caso: voz con la pantalla apagada, cámara, compartir pantalla, pasar de Wi-Fi a datos andando, auriculares Bluetooth que se apagan, y otra app encima. Anota modelo, sistema, red, resultado y temperatura.

**Cerrada cuando** la tabla de la Parte 2 tiene números de teléfonos y el relay de producción está escrito.

### F1 · Señal ligera (G-01, G-02)

Medido con una oferta real de Chrome 159: 6.100 caracteres, 1.600 bytes comprimida, y **unos 400 bytes** si se comprime contra otra oferta del mismo navegador. Lo imprescindible (nombre y clave de ICE, huella, papel, identificadores y candidatos) son 1.240 sin comprimir.

1. Formato compacto: plantilla versionada y solo lo que cambia. Quien no conozca la plantilla recibe la oferta entera. El objetivo son 600 caracteres por oferta o respuesta, ya en base64.
2. Un solo mensaje por entrada: quien entra ofrece a todas las personas a la vez, y cada una contesta con uno. Hoy manda uno por pareja. Cambia quién ofrece (`offersTo`), así que se negocia con un número de versión en `join`; con una app anterior dentro, se sigue como hoy.
3. Que lo que no quepa se vea: `fitsInPost` falso tiene que reintentar sin los candidatos que sobran, y si no cabe, decirlo en pantalla.
4. Propón al operador cuánto se guardan esos mensajes en el móvil. Una oferta de ayer no sirve para nada.

**Cerrada cuando** reunir a 6 cuesta ≤ 25 KB y ≤ 30 mensajes, y una llamada con una persona en la app anterior funciona igual.

### F2 · Volver antes, y gastar menos relay (G-03, G-04)

1. Un latido por el canal de datos cada 500 ms, de pocos bytes. Con él, 1,5 s sin nada ya es un camino perdido, también con DTX. Comprueba en P5 y P6 que no salta por error en 20 llamadas de cinco minutos.
2. La primera conexión descubre qué dirección del relay funciona; las demás empiezan por esa. Mide reservas y tiempo de entrada.
3. Reiniciar el camino en vez de la conexión entera (`lib/calls/repath.ts` ya lo hace entre dos). Úsalo si gana a volver a entrar; si no, no.
4. Quien vuelve, vuelve con la imagen pequeña y sube después.

**Cerrada cuando** oír otra vez a quien cambia de red tarda ≤ 3 s con 4 personas, en 20 cambios, y el peor caso ≤ 6 s.

### F3 · La imagen justa (G-06, G-14, G-15)

1. Pide las líneas que se dibujan: el tamaño del recuadro, en escalones, para no cambiar en cada giro. Decide mirando cuántas líneas por punto hacen falta: la densidad entera de un móvil pediría más de lo que se envía hoy.
2. Quien habla, mejor que los demás. Con 5 o más personas, la voz más alta recibe el doble de caudal y las otras lo ceden. El total por persona no cambia.
3. La cámara se apaga mientras compartes, y vuelve si estaba encendida. En iPhone, si no se puede reabrir sin un toque, ofrece el botón.
4. Escala recalculada cuando cambia el tamaño de lo compartido.
5. Un móvil que se calienta o se queda sin procesador (`qualityLimitationReason: 'cpu'`) baja un escalón su imagen, antes que la voz.

**Cerrada cuando** 6 personas en móvil gastan un 25 % menos de procesador que hoy, medido en un Android modesto, y nadie ve su imagen peor en su tamaño.

### F4 · Compartir pantalla desde Android (G-07)

La app de Android es una web dentro de Chrome, con un módulo nativo que ya habla con la página (`scripts/android/java/near/Page.java`). La captura la hace el sistema (MediaProjection).

Obligaciones del sistema [fuente]: servicio en primer plano de tipo `mediaProjection` con su permiso, consentimiento de la persona **en cada sesión**, un solo uso por permiso, y atender `onStop()`. En Play Console hay que declarar ese tipo de servicio, con un vídeo.

1. **Prueba antes de construir.** Dos caminos, un día cada uno, en los dos teléfonos del operador:
   - **A.** El módulo abre una conexión WebRTC con la propia página, dentro del móvil, y la página reenvía esa imagen en lugar de la cámara. Encaja con lo que hay: para el grupo es una pantalla más.
   - **B.** El módulo comprime en H.264 y manda los trozos por el canal de mensajes; la página los abre con WebCodecs. No añade una librería grande, pero el canal solo lleva texto y hoy admite 400.000 caracteres por mensaje.
2. Lo que decide: 720 líneas a 8 imágenes por segundo o más, ≤ 400 ms de retardo, y **que siga diez minutos con otra app delante**. Mide también cuánto crece el APK.
3. Si con otra app delante Chrome para la página, ni A ni B sirven. Entonces el módulo entra en la llamada como un segundo aparato de la misma persona, y eso cambia la regla de un recuadro por persona.
4. El botón aparece solo si la versión instalada lo tiene. En Chrome sin la app: «Para compartir tu pantalla, abre Ledger Chat desde la app».

**Cerrada cuando** los dos teléfonos comparten diez minutos en una llamada de 4, con acta, y Play acepta la versión en la prueba cerrada.

### F5 · iPhone y iPad

1. Con iOS 27, comprueba en un aparato real qué pasa al cambiar de Safari a otra app mientras compartes, con la app instalada en la pantalla de inicio y sin instalar. Es lo que más dudas tiene, y no hay documentación.
2. Con versiones anteriores no hay forma desde la web. Hace falta la app nativa con una extensión de emisión (ReplayKit). Va con el plan de la App Store: `PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md`.
3. Sello en Safari y Firefox: `canSealHere` solo dice que sí en Chrome. El trabajo «Sealed calls (webkit)» pasa en GitHub; falta un iPhone.

### F6 · Bluetooth: que no estorbe, y que ayude (G-08, G-09)

1. **Que no estorbe.** La página avisa al módulo de que hay una llamada, y `Reach.java` busca con el modo de poco consumo mientras dure. Mide cortes de sonido con auriculares en los dos teléfonos: con el Bluetooth de mensajes apagado, encendido, y encendido con el aviso.
2. **Llamada sin internet, dos personas en la misma Wi-Fi o con una dando conexión a la otra.** El Bluetooth lleva la señal y el Wi-Fi lleva la voz y la imagen. Una nota de `lib/nearby` admite 2.016 bytes: **sin F1 no cabe una oferta**. En ese modo las dos personas ven su dirección en la red local, así que se pregunta antes. `docs/protocol/NEARBY_SPEC.md` hoy rechaza las llamadas: hay que cambiar la especificación y su prueba.
3. El vídeo no va por Bluetooth: una persona envía aquí 1,2 Mbps. No lo intentes ni lo anuncies.

### F7 · El segundo cifrado, también en grupo (G-10)

1. Lleva `lib/calls/seal` a cada conexión de la malla. Las claves se acuerdan por parejas con el mismo acuerdo híbrido que en las de dos. La huella ya viaja firmada por la conversación del grupo.
2. Falla cerrado entre versiones nuevas: si el sello no se puede comprobar, esa conexión no lleva voz y la pantalla lo dice.
3. Mide cuánto cuesta en un Android modesto con 6 personas. Si supera el 10 % del procesador, propón al operador qué hacer.

### F8 · Más de 6 personas: servidor de vídeo que no puede abrir nada (G-11)

**E-01 decidida el 28-dic-2026: Cloudflare Realtime.** Construido y medido en el laboratorio (`lib/calls/sfu`, `docs/audit/VERIFICATION_2026-12-28_LLAMADA_DE_GRUPO_CLOUDFLARE.md`). Falta Cloudflare de verdad, teléfonos y, para más de unas cien personas, un árbol de claves: hoy los mensajes de claves crecen con el cuadrado.

1. Una interfaz con dos formas de transporte, la malla y el servidor. La sesión, las pantallas y `want` no saben cuál hay debajo.
2. Cada persona envía su imagen una vez, en tres tamaños, y recibe solo lo que dibuja. La voz, de las 5 personas más altas.
3. **Claves.** Un secreto por época de la llamada, generado por quien lleva el latido y sellado para cada participante con la clave pública de su `join` (`lib/crypto/hybrid-seal.ts`). Cada emisor deriva la suya. Época nueva cuando alguien entra o sale, agrupando los cambios de 10 s. Con 25 personas son unos 40 KB por época. **No publiques el secreto en el grupo:** cualquier miembro podría escuchar sin salir en la lista.
4. Cuando el motor propio esté encendido (`docs/wire/STATUS.md`), la llamada es un subgrupo MLS y esto se simplifica. Diseña para poder cambiarlo.
5. Rutas nuevas con `requireWallet(req)`, `getClientIP(req)` y límite de frecuencia. El servidor no conoce los miembros del grupo: el nombre de la sala es el hash de un secreto que solo está en la conversación, y a quien entre sin las claves no se le oye ni se le ve. Las rutas retiradas de `lib/security/retiredRoutes.ts` siguen retiradas.
6. Di en la pantalla «qué ve nuestro servidor» lo que cambia: quién habla con quién por dirección y tamaño, nunca el contenido. El nivel de voz va fuera del cifrado si lo usa el servidor: decide si compensa.
7. Pasar de malla a servidor a mitad de llamada, al entrar la séptima persona, con un corte de voz ≤ 500 ms.

**Cerrada cuando** 25 personas con cámara en el banco repartido tienen ≤ 1 % de voz inventada y ≤ 1,3 Mbps de subida, una lectura del tráfico en el servidor no abre nada, y una revisión externa ha mirado las claves.

### F9 · Que se use de verdad (G-12, G-13)

1. Aviso de «hay una llamada en este grupo» con la app cerrada, según D-06, sin nombres en el aviso. Nunca un timbre para todo el grupo.
2. En comunidades: quién puede empezar, quién puede compartir pantalla, y que quien administra pueda sacar a alguien de la llamada. Lo comprueba cada dispositivo con los roles del grupo.
3. Cuadrícula que se entiende con 12 personas: quien habla, primero, y el resto por orden de entrada, sin que nadie salte de sitio.

### F10 · La puerta antes de abrir a miles

Se abre por porcentaje de cuentas (`lib/flags/rollout.ts`): 5 %, 25 %, 100 %, con una semana entre pasos. Para pasar al siguiente:

- [ ] 500 llamadas simuladas a la vez contra el servidor de mensajes y el relay, sin que suban los tiempos de los mensajes normales.
- [ ] Tope mensual de gasto puesto y probado: al llegar, las llamadas bajan a solo voz antes de cortarse.
- [ ] Contadores anónimos de D-07: conecta o no, segundos hasta oír, cambios de red que no vuelven.
- [ ] Un relay que se cae a mitad de llamada: todas vuelven, con su tiempo.
- [ ] Ningún teléfono de la lista sin acta en los últimos 30 días.

---

## 7. Lo que no se toca

- Relay obligatorio en los grupos (`iceTransportPolicy: 'relay'`) y ninguna dirección en las ofertas (`relayOnlySdp`). F6 es la única excepción y pregunta antes.
- Que un micrófono o una cámara no se abren si la llamada no puede empezar, y se cierran al salir (`test/unit/calls/group-call-ends-with-chat.dom.test.ts`).
- La salida de audio, el botón de compartir y cualquier otro control: solo donde el dispositivo pueda hacerlo.
- El motor de mensajes, las claves y la derivación de cuentas.
- Los textos legales (OD-8). Lo que haga falta cambiar, como propuesta.

---

## 8. Lo que decide el operador

| # | Decisión | Recomendación |
|---|---|---|
| **E-01** · decidida: A, sin límite de personas | ¿Servidor de vídeo para más de 6 personas? **A.** Cloudflare Realtime: el mismo precio que su relay y sin máquinas que cuidar. **B.** LiveKit en una máquina propia con UDP; Railway no lo admite. **C.** Quedarse en 6 | A si producción ya usa el relay de Cloudflare: no entra nadie nuevo. B más adelante, dentro de Ledger Relay. En los dos casos con las claves de F8 |
| **E-02** | Tope de personas que se anuncia | 6 con cámara, cuando lo confirmen los teléfonos. Hasta entonces, ninguno |
| **E-03** · decidida: sin tope | Tope mensual de gasto (es D-08) | Ponerlo antes de abrir. Cuentas abajo |
| **E-04** | Quién puede empezar una llamada en una comunidad | Quien administra, y quien esta persona elija |
| **E-05** | Aviso de llamada con la app cerrada (es D-06) | Sí, sin nombre del grupo |
| **E-06** | Llamadas sin internet, enseñando la dirección local a la otra persona | Sí, solo entre contactos y preguntando cada vez |
| **E-07** | Límites del relay propio | Subirlos según F0, no quitarlos |

**Cuánto cuesta el relay.** Cloudflare cobra lo que sale hacia las personas: 0,05 $ por GB, con 1.000 GB gratis al mes entre relay y servidor de vídeo [fuente]. Con lo medido aquí:

| Llamada | GB por persona y hora | Horas-persona gratis al mes | Después |
|---|---|---|---|
| 4 con cámara | 0,55 | 1.800 | 0,028 $ por persona y hora |
| 8 solo voz | 0,13 | 7.900 | 0,006 $ por persona y hora |

Mil personas con dos horas diarias de vídeo en llamadas de 4 son unos 33.000 GB y **1.600 $ al mes**. Un servidor de vídeo no baja esa cuenta, porque se cobra lo que cada una recibe: baja lo que sube cada móvil. Lo que la baja es F3.

**De referencia para B:** LiveKit publica que una máquina de 16 núcleos aguanta una reunión de 150 personas enviando y recibiendo 720p, al 85 % de procesador, y que cada sala tiene que caber en una sola máquina [fuente]. Nuestras imágenes son más pequeñas; no se ha medido.

---

## 9. Fuentes

- Medidas propias: `docs/audit/VERIFICATION_2026-12-28_LLAMADA_DE_GRUPO.md`. La señal (peso, compresión, reservas), el límite del relay y el cambio de red salen de `scripts/calls/group-roads.mjs`; la imagen y la voz, de `scripts/calls/group-engines.mjs`.
- Precio y qué se cobra: developers.cloudflare.com/realtime/sfu/pricing y /realtime/turn/faq. Límites: /realtime/sfu/limits.
- LiveKit, pruebas de carga y una sala por máquina: docs.livekit.io/transport/self-hosting/benchmark y /concepts/livekit-sfu.
- Railway no recibe UDP: station.railway.com/feedback/allow-outbound-udp-traffic-0f74101c.
- Pantalla en Android: developer.android.com/media/grow/media-projection. Declaración en Play: support.google.com/googleplay/android-developer/answer/13392821.
- `getDisplayMedia` por navegador: openpwa.net/reference/capabilities/screen-capture (datos de MDN). iPhone con iOS 27: github.com/bigbluebutton/bigbluebutton/issues/26200.
- Cifrado por tramas con un servidor en medio: RFC 9605 (SFrame). Un ejemplo público y revisado: daveprotocol.com (Discord, MLS y claves por emisor).

Revalida precios, límites y soporte de navegadores antes de decidir: cambian.
