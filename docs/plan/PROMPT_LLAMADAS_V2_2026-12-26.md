# PROMPT · Llamadas V2: sonido, señal débil y conexión sin fallos

> 26-dic-2026 · escrito sobre `main` en `6608a8e4`, leyendo el código y midiendo en Chrome 159.
> Sitio en el repo: `docs/plan/PROMPT_LLAMADAS_V2_2026-12-26.md`.
> Continúa `PROMPT_LLAMADAS_2026-12-24.md` (V1). Sus reglas, perfiles de red P0 a P10, casos VIS y S y plantillas siguen valiendo. Este documento cambia el orden de trabajo y corrige dos conclusiones de V1.
> Mandan `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md`.

**Para arrancar, pega esto en Claude Code:**

```text
Lee docs/plan/PROMPT_LLAMADAS_V2_2026-12-26.md entero y sigue la Parte 3.
Trabaja en la primera fase sin cerrar. Una rama y un PR por fase, sin fusionar.
Primero reproduce y mide en el banco, después arregla, después vuelve a medir.
Lo que no hayas medido, escríbelo como «no verificado».
Al terminar dime: qué mejoró y de qué número a qué número, qué empeoró,
qué no has podido probar y qué necesitas de mí.
```

---

> **Corregido el mismo día, al medir con la app.** F1 a F5 están hechas en la rama `claude/llamadas-voz-y-red`: los números de la app están en `docs/audit/VERIFICATION_2026-12-26_LLAMADAS_VOZ_Y_RED.md` y mandan sobre los de la Parte 2, que salieron de una página mínima. Dos cosas de aquí no eran así en la app:
>
> - **N-03.** Con la voz de la app, la protección contra pérdidas sí funciona a 16 kbps: la llevaba entre el 80 % y el 87 % de los paquetes en P6. El cero de 2.3 es de la página mínima.
> - **La voz inventada en P6** no era el 8,5 % sino el 5,5 % en la app de ese día.

## 1. Misión

Eres el ingeniero de voz en tiempo real de Ledger Chat. Consigue que dos personas se oigan bien con cualquier red de móvil, que la llamada conecte rápido, que sobreviva a los cambios de red y que termine a la vez en las dos pantallas.

Cuando dos cosas compitan, este es el orden: privacidad, voz sin cortes, pantallas que dicen la verdad, poco retardo, vídeo nítido.

**Está terminado cuando** se cumple esta tabla en el banco, con 20 llamadas por fila, y dos móviles reales la confirman:

| Medida | Laboratorio, 26-dic | Objetivo |
|---|---|---|
| Voz inventada por el receptor en el borde de cobertura (P6), mediana | 8,5 % | ≤ 5,5 % |
| Subida que ocupa la voz en P6 | 53 kbps | ≤ 45 kbps |
| Nota PESQ de la voz con 10 % de pérdida | 1,9 | ≥ 2,7 |
| Retardo que añade la mejora en P6 | — | ≤ 250 ms |
| Vuelta de la voz desde que empieza la recuperación, 3G buena (P4) | 1,4 s | ≤ 1,0 s |
| Lo mismo en 3G mala (P5) | 2,9 s | ≤ 1,8 s |
| Lo mismo en P6, mediana y peor caso | 5,2 s y 12,1 s | ≤ 3,6 s y ≤ 5 s |
| Llamadas a medias, micrófonos abiertos o «Reconnecting…» falsos en 200 llamadas | Sin dato | 0 |
| P0 a P3 (Wi-Fi, 5G y 4G) | — | Nada empeora |

La columna del laboratorio sale de una página mínima, no de la app (Parte 2). **Tu primer trabajo es sacar los mismos números con la app real.** Si difieren, valen los tuyos: corrige la tabla.

No escribas «perfecto», «sin fallos» ni «mejor que WhatsApp» en ningún sitio. Escribe el número.

---

## 2. Lo que se midió el 26-dic-2026

Chrome 159, dos `RTCPeerConnection`, voz grabada en bucle, los perfiles de `scripts/ui/slow-link.mjs` con la subida de una persona y la bajada de la otra encadenadas, y 20 bytes por trama en lugar del sello.
Sin PeerJS, sin TURN real, sin teléfonos, sin Safari ni Firefox.

### 2.1 Con señal débil, los paquetes gastan más que la voz

La app manda 50 paquetes de voz por segundo. Cada uno lleva unos 95 bytes de cabeceras, cifrado y sello, para unos 38 de voz.

| Voz | Paquetes/s | Ocupa en la red |
|---|---|---|
| 16 kbps cada 20 ms (nivel `voice` de hoy) | 50 | unos 54 kbps |
| 16 kbps cada 60 ms | 17 | unos 28 kbps |
| **24 kbps cada 60 ms** | 17 | **unos 35 kbps** |

En P6 la subida es de 60 kbps: la voz «ligera» de hoy la llena casi entera.

### 2.2 El tamaño del paquete sí se puede cambiar en plena llamada

`VERIFICATION_2026-12-24_CALL_WEAK_NETWORKS.md` dice que hace falta una negociación que PeerJS no permite. **No es así.** Cada lado puede renegociar consigo mismo sobre `conn.peerConnection`: oferta propia, y como respuesta la descripción remota que ya tiene, con `a=ptime:60`. No viaja ningún mensaje y la otra app no se entera, así que vale con versiones antiguas.

Comprobado en los dos lados, ida y vuelta (20, 60, 40 y 20 ms), con vídeo y canal de datos en la misma conexión: ninguna congelación, ningún evento `track` nuevo, como mucho 40 ms de voz rellenada al cambiar. Código en el anexo A.

### 2.3 A 16 kbps la protección contra pérdidas no funciona (en la página mínima; en la app sí, ver arriba)

`useinbandfec=1` está en el SDP, pero a 16 kbps y 20 ms Opus no la usa: `fecPacketsReceived` fue 0 en las 12 llamadas medidas. A 24 kbps y 60 ms, en P6, la llevaba entre el 47 % y el 88 % de los paquetes.

| En P6, 7 llamadas por fila (mediana) | Voz inventada | Subida | Búfer |
|---|---|---|---|
| Hoy: 16 kbps, 20 ms | 8,5 % | 53 kbps | 125 ms |
| 24 kbps, 60 ms | **5,4 %** | **43 kbps** | 294 ms |

El precio son unos 200 ms más de retardo por sentido. En 3G mala (P5) no mejoró: 4,7 % frente a 5,6 % de media. **Es una medida para el borde de cobertura, no para todas las redes.**

Nota PESQ de banda ancha con libopus, dos frases, 6 repeticiones, dos modelos de pérdida. Es una nota automática, no un oído:

| Voz | Sin pérdida | 5 % | 10 % | 15 % |
|---|---|---|---|---|
| 16 kbps, 20 ms (hoy en `voice`) | 4,14 | 2,7 | 1,9 | 1,6 |
| 24 kbps, 20 ms (hoy en `light`) | 4,38 | 2,9 | 2,3 | 1,9 |
| 32 kbps, 20 ms (hoy en `full`) | 4,45 | 3,2 | 2,4 | 1,95 |
| **24 kbps, 60 ms** | 4,33 | 3,0 | **2,8** | **2,3** |
| 48 kbps, 20 ms | 4,52 | 3,2 | 2,5 | 2,0 |

### 2.4 Al perder el camino, reiniciar gana a empezar de cero en 3G

Hoy `lib/calls/resume.ts` marca otra conexión entera, con su DTLS y su sello. Tiempo desde que empieza hasta que se oye en los dos lados, 8 veces por fila:

| Red | Conexión nueva (hoy) | `iceRestart` |
|---|---|---|
| 4G (P2) | **0,54 s** | 0,78 s |
| 3G buena (P4) | 1,44 s | **0,87 s** |
| 3G mala (P5) | 2,87 s | **1,60 s** |
| Borde (P6) | 5,15 s, peor 12,1 s | **3,40 s, peor 4,2 s** |

En 4G no gana. No des por hecho que siempre es mejor.

---

## 3. Protocolo de cada sesión

1. `git fetch origin main`. Lee las últimas entradas de `EXECUTION_LEDGER.md`, `docs/plan/LLAMADAS/REGISTRO.md` y los PR abiertos que toquen `lib/calls` o `LedgerChatV2.tsx`.
2. Comprueba que el hallazgo sigue existiendo en el código de hoy. Si ya está arreglado, anótalo y pasa al siguiente.
3. Pasa la batería de llamadas antes de tocar nada:

```bash
npx vitest run test/unit/calls test/unit/relay test/unit/activities \
  $(git ls-files 'test/unit/chat/*call*') --reporter=dot
```

4. Escribe la prueba que falla. Si no se reproduce, escribe «no reproducido» y no arregles nada.
5. Arregla. Cada cambio de comportamiento, detrás de su interruptor en `lib/flags/rollout.ts`, con sal propia y leído al **empezar** la llamada.
6. Mide antes y después con el mismo perfil y la misma máquina. Da la mediana, el peor caso y cuántas llamadas fueron.
7. Prueba app nueva con app publicada, en los dos sentidos (`ANA=` y `BRUNO=` en el banco).
8. Pide una segunda lectura a un agente que no haya visto tu razonamiento, con el encargo de demostrar que está mal. Arregla lo que encuentre.
9. Informe `docs/audit/VERIFICATION_<fecha>_LLAMADAS_<TEMA>.md`, registro, ledger y PR abierto sin fusionar.

---

## 4. Hallazgos

[M] medido · [C] leído en el código · [?] sospecha, compruébala.

| ID | | Qué pasa | Dónde |
|---|---|---|---|
| **N-01** | [C] | Las llamadas de producción se conectan por el servidor **público** de PeerJS, gratuito y de terceros. Lo dice `VERIFICATION_2026-12-26_LLAMADAS.md`. Mientras siga así, nada de lo hecho en `relay/src/signalling.mjs` protege a nadie | Variables de Railway, `peerServerOptions` |
| **N-02** | [M] | Con señal débil, siete de cada diez bytes enviados no son voz (2.1) | `VOICE_BITRATE`, `tuneSenders` |
| **N-03** | [descartado] | La FEC está pedida y no actúa en el nivel `voice` (2.3). En la app sí actúa | `VOICE_BITRATE.voice` |
| **N-04** | [C] | Nadie mide lo que se oye. `adapt.ts`, `metrics.ts` y el banco cuentan paquetes perdidos; un paquete que llega tarde también es un hueco y no se cuenta | `sendReading`, `callQualityFromStats`, `calls-two-person.mjs` |
| **N-05** | [C] | `voice` manda siempre 16 kbps, aunque al parar el vídeo queden 200 kbps libres (P5) | `VOICE_BITRATE` |
| **N-06** | [M] | Recuperarse cuesta una conexión entera (2.4) | `dialResumeRef`, `lib/calls/resume.ts` |
| **N-07** | [C] | Al contestar, si el primer camino no sale, se espera hasta 40 s sin volver a intentarlo | `ICE_CONNECT_MS`, `goLiveWhenConnectedRef` |
| **N-08** | [C] | La voz tiene un techo de 32 kbps también en Wi-Fi y 5G | `OPUS_PARAMS.maxaveragebitrate` |
| **N-09** | [C] | La pantalla solo se mantiene encendida en vídeo, y no se usa `navigator.audioSession` (L-17 y L-18 de V1, abiertos) | Efecto B32 de `LedgerChatV2.tsx` |
| **N-10** | [C] | Con la app cerrada no suena: el push solo va a tus propios dispositivos (L-19, abierto) | `app/api/push/send` |
| **N-11** | [?] | En iPhone, elegir el altavoz puede decir que sí y no cambiar nada (WebKit 320087) | `canPickOutput`, `setSinkId` |
| **N-12** | [?] | Tras un reinicio del audio del sistema en iOS 26, el micrófono puede no volver a abrirse (WebKit 319706). `recoverMicrophone` solo reintenta si cambia la lista de aparatos | `lib/calls/devices.ts` |

---

## 5. Fases, en este orden

Cada fase se cierra con su número. Antes de la apertura del 1-ene-2027, solo F1, F2 y F3. Las demás van después: no metas un cambio de motor la semana de la apertura.

### F1 · Señalización propia (N-01)

Es lo que más riesgo quita y casi no lleva código.

1. Confirma qué servidor usa hoy producción mirando a qué host abre el WebSocket el navegador. No leas secretos.
2. Prepara para el operador la lista exacta de variables y pasos de Railway, con `docs/CALLS.md` y `docs/infra` como base. Son variables de compilación: hace falta volver a desplegar.
3. Comprueba después: `/health` responde, dos cuentas se llaman, y reiniciar el servidor durante una llamada no la corta.
4. Escribe qué verá quien tenga abierta una página anterior: hasta que recargue, estará en otro servidor. Propón la hora de menos uso.
5. D-04 (quitar la nube pública como respaldo) la decide el operador. Mientras tanto, cuenta en el dispositivo cuántas veces se usa.

**Cierre:** 20 llamadas entre dos redes distintas con la señalización propia y cero conexiones a `peerjs.com`.

### F2 · Medir lo que se oye (N-04)

1. En `lib/calls/metrics.ts` y en el banco, por diferencia entre lecturas: `concealedSamples` menos `silentConcealedSamples` sobre `totalSamplesReceived`, `fecPacketsReceived`, `jitterBufferDelay / jitterBufferEmittedCount`, paquetes por segundo, kbps reales y nº de huecos de más de 100 ms.
2. `callQualityFromStats` marca «Low quality» con voz inventada > 5 %, aunque no falten paquetes.
3. Donde un navegador no dé un campo, se sigue con lo que hay. Prueba con muestras grabadas.
4. El perfil P1 (5G) está en V1 y falta en `slow-link.mjs`: añádelo (subida 15 Mbps, bajada 80 Mbps, 15 ms, jitter 6 ms, pérdida 0,1 %).
5. Línea base de la app en P0, P1, P2, P4, P5 y P6, 20 llamadas cada una, en voz y vídeo.

Nada sale del dispositivo salvo que el operador apruebe D-07.

**Cierre:** la tabla de la Parte 1 rellena con números de la app.

### F3 · Voz para señal débil (N-02, N-03, N-05)

1. `lib/calls/packets.ts` con la función del anexo A. Pura en lo posible, con pruebas sobre SDP reales de Chrome, Safari y Firefox.
2. **Una sola cola de negociación por conexión.** El cambio de paquete, `iceRestart` (F4) y cualquier otra negociación pasan por ella. Dos a la vez rompen la llamada.
3. Amplía `adapt.ts` para que decida también paquete y kbps. Punto de partida; el banco manda:

| Situación | Vídeo | Voz |
|---|---|---|
| `full` | Como hoy | 32 kbps, 20 ms |
| `light` | 180 líneas | 24 kbps, 20 ms; con pérdida de voz ≥ 5 %, 40 ms |
| `voice` con sitio (≥ 100 kbps) | Parado | 32 kbps, 20 ms |
| `voice` justo (60 a 100 kbps) | Parado | 24 kbps, 40 ms |
| `voice` en el borde (< 60 kbps) | Parado | 24 kbps, 60 ms |
| Menos de 40 kbps | Parado | 16 kbps, 60 ms |

4. Con solo voz la estimación del navegador no sube, como ya dice `adapt.ts`. No la uses sola: combina pérdida, RTT y lo último que cupo.
5. Un cambio de paquete cada 10 s como mucho. Si falla, `rollback` y se sigue a 20 ms, sin aviso en pantalla.
6. Comprueba que `lib/calls/seal` sigue sellando después de cada cambio, con el worker de verdad.
7. Experimento aparte, en el banco: RED a 12 kbps y 60 ms. En la simulación ocupa unos 35 kbps y a 5 % de pérdida puntuó 3,2 a 3,4. Solo entra si gana también en Chrome.
8. Interruptor `callVoicePackets`: 5 %, 25 %, 100 %.

**Cierre:** las cuatro primeras filas de la Parte 1, y P0 a P5 sin empeorar.

### F4 · Volver antes cuando cambia la red (N-06, N-07)

1. Añade `iceRestart` sobre la conexión que ya existe, sin quitar PeerJS. La oferta puede ir por la vía que ya usan `hangup` y `decline`. Compara con mandarla por `peer.socket` y elige midiendo.
2. Antes de reiniciar, pon credenciales TURN vigentes con `setConfiguration`. Quedan menos de 10 minutos: pídelas nuevas.
3. **Seguridad:** de un reinicio solo se aceptan `ice-ufrag`, `ice-pwd` y candidatos. Si cambia la huella DTLS, se ignora. Solo de la persona de la llamada y con su `callId`.
4. Actúa antes de que ICE diga `failed`: ahí PeerJS cierra la conexión. La detección de `lib/calls/network.ts` ya llega a tiempo.
5. Si no se oye nada en 1 s, marca además la conexión nueva de hoy. La primera que lleve voz gana y la otra se cierra. En 4G puede ganar la nueva: mide las dos y quédate con lo que diga el banco.
6. N-07: si al contestar no hay camino en 8 s, reinicia ICE una vez. A los 40 s se rinde, como ahora.
7. Con una versión antigua al otro lado, todo sigue como hoy.
8. Interruptor `callIceRestart`.

**Cierre:** las tres filas de «vuelta de la voz», más 12 cambios de red seguidos en una llamada de 60 minutos sin que se corte.

### F5 · Caza de fallos de conexión y desconexión

No arregles solo los fallos conocidos: **genera los que nadie ha visto.**

1. Prueba por modelo con reloj falso y semilla: dos personas, secuencias al azar de hasta 40 acciones, 10.000 por noche. Ante un fallo, reduce la secuencia a la más corta y conviértela en prueba fija.
   - **Acciones:** llamar, contestar, rechazar, cancelar, colgar, silenciar, encender y apagar cámara, girarla, compartir, minimizar, recargar, cerrar pestaña, abrir otra, contestar en otro dispositivo.
   - **Red:** cae, vuelve, cambia de IP, pierde solo la subida, pierde solo la señalización, UDP bloqueado.
   - **Mensajes:** llegan tarde, dos veces, desordenados o nunca.
2. Invariantes, comprobados en los **dos** lados tras cada acción:
   - Las dos pantallas cuentan la misma llamada, o dejan de contradecirse en 2 s en 4G.
   - Siempre se llega a `idle`. Nunca hay dos llamadas a la vez.
   - Ninguna señal vieja revive, corta o renombra una llamada.
   - Al terminar: micrófono y cámara sueltos, ninguna conexión abierta, sin timbre, sin temporizadores.
   - El reloj solo corre si llega voz o hay silencio de verdad.
   - «Reconnecting…» no aparece si la otra persona ha colgado.
3. Los mejores 30 casos, con la app real en el banco. Incluye los que el modelo no ve:

| Caso | Qué se espera |
|---|---|
| Wi-Fi y datos alternando cada 5 s durante un minuto | Una sola llamada, sin subir de nivel mientras dura |
| Las dos personas cambian de red a la vez | Vuelve |
| La señalización cae **durante** una recuperación | Vuelve al abrir otro socket |
| Se pierde solo la subida de una persona | Se avisa a las dos |
| Operador solo IPv6 (NAT64) y VPN que se enciende a mitad | Conecta y sobrevive |
| Hotel u oficina con UDP bloqueado | Conecta por TLS en el 443 |
| Portátil suspendido 30 s, y móvil 30 s en otra app | Vuelve, o termina limpio en los dos lados |
| Llamada de más de 6 h | Las credenciales TURN se renuevan y un cambio de red posterior funciona |
| Llamada normal, Siri o alarma en mitad | El micrófono vuelve solo, o hay un botón que lo dice |
| Auriculares Bluetooth que se apagan | Sigue por el teléfono |
| Batería agotada | El otro lado termina a los 25 s con un motivo |
| 200 llamadas seguidas | La última, igual que la primera en tiempo y memoria |

4. De los 72 casos VIS y los 12 S de V1, lista los que **no** tienen prueba y empieza por ellos.

**Cierre:** tres noches seguidas en verde. Cada fallo encontrado deja su prueba.

### F6 · Sonido con buena red (N-08)

1. Sube el techo del SDP a 64.000 y prueba 48 kbps en `full` cuando sobre red. La nota automática apenas se mueve (4,45 a 4,52), así que decide el oído: tres personas, 10 frases, a ciegas. Si no lo notan, se queda en 32.
2. Bluetooth: al abrir el micrófono de unos auriculares, el sonido puede bajar a calidad de teléfono. Si `getSettings().sampleRate` es 16.000 o menos, ofrece usar el micrófono del aparato. No lo cambies sin preguntar.
3. Eco, volumen que sube y baja y ruido de fondo: 5 grabaciones por móvil con altavoz, antes y después de cada cambio.
4. Después de recuperar la red, mira si el búfer se queda alto. Prueba `jitterBufferTarget` solo si pasa, y devuélvelo a su valor.

**Cierre:** prueba a ciegas publicada en el informe, gane lo que gane.

### F7 · iPhone y Android de verdad (N-09, N-11, N-12)

1. `audioSession.type = 'play-and-record'` en llamada y `'auto'` al terminar, si existe.
2. Pantalla encendida también en voz, si las pruebas confirman que al bloquearse se pierde el micrófono. Apunta la batería.
3. Altavoz en iPhone: comprueba que cambia de verdad. Si no cambia, no ofrezcas la opción.
4. Micrófono que no vuelve: que no dependa solo de `devicechange`. Intentos espaciados y con final, y un texto que diga qué hacer.
5. Hoja física 21.4 de V1, con dos móviles, en Wi-Fi, 4G y 3G forzada.

**Cierre:** hojas firmadas. Sin teléfonos, esta fase queda «no verificada», y se dice.

### F8 · Conectar mientras suena, y sonar con la app cerrada (N-10)

Depende de D-02 y D-06. En P6, montar la primera conexión tardó entre 4 y 12 s: hacerlo mientras suena es lo único que lo esconde. Únicamente entre contactos aceptados, nunca con bloqueados ni retenidos por G8, y sin que salga un paquete de voz antes de aceptar.

**Cierre:** «contestar → primera voz» de la 6.2 de V1, con el antes y el después.

### F9 · Compararse con WhatsApp y Telegram

Método de la Parte 16 de V1: mismos móviles, misma red, a ciegas. La tabla entera va al informe interno, con lo que perdamos.

Parte de esto: Meta tiene un códec propio, MLow, para redes muy pobres, y en su prueba a 6 kbps sacó 3,9 frente a 1,89 de Opus. En ese extremo una web con Opus no va a ganar. Donde sí se puede competir es de 25 kbps para arriba, en recuperación y en privacidad.

---

## 6. Lo que no se toca

- Relay obligatorio por defecto (D-01), el sello de `lib/calls/seal` y la comprobación de quién está al otro lado.
- Derivación de cuentas, `keys.ts`, `passkey.ts`, wallet privada, bloqueos, G8, `requireWallet`, límites de frecuencia.
- El protocolo del servidor de señalización: las apps instaladas tienen que seguir llamando.
- **DTX no se enciende.** Ahorra datos, pero deja ver desde fuera cuándo habla cada persona. Si se plantea, lo decide el operador.
- Nada de direcciones, nombres ni textos en métricas o registros.
- Ninguna cifra de latencia nueva en pantalla. Textos nuevos en los idiomas de la app, en `lib/i18n/messages/<lang>.d/`.
- No dependas de DRED ni de WARP/SPED: libwebrtc dijo en mayo de 2026 que no tenía planes inmediatos para DRED, y SPED está detrás de una prueba interna de Chrome que una web no puede encender. Vuelve a mirarlo cada trimestre.

---

## 7. Lo que decide el operador

Por orden de efecto. Prepara cada una con coste y riesgo en `docs/plan/LLAMADAS/DECISIONES.md`, y sigue con lo que no dependa de ellas.

1. Poner la señalización propia en producción (F1), y D-04: quitar la nube pública.
2. D-06: aviso push de llamada con la app cerrada.
3. D-02: preparar la conexión mientras suena.
4. D-07: contadores anónimos de calidad, para saber si una versión empeora.
5. D-08: tope mensual de gasto en TURN, antes de la apertura.
6. Dos móviles, un iPhone y un Android, 40 minutos, para F7.

---

## Anexo A · Cambiar el tamaño del paquete en plena llamada

Probado en Chrome 159 en los dos lados, con vídeo y canal de datos. Falta: PeerJS, el worker del sello de verdad, Android, Safari y Firefox.

```ts
const sinCandidatos = (sdp: string) =>
  sdp.split('\r\n').filter((l) => !/^a=(candidate|end-of-candidates)/.test(l)).join('\r\n');

/** Solo en la sección de audio: el otro lado «pide» paquetes de `ms`. */
const conPtime = (sdp: string, ms: number) =>
  sdp.split(/\r\n(?=m=)/).map((s) => (!s.startsWith('m=audio') ? s
    : s.split('\r\n').filter((l) => !/^a=(max)?ptime:/.test(l))
        .flatMap((l) => (l === 'a=rtcp-mux' ? [l, `a=ptime:${ms}`, `a=maxptime:${ms}`] : [l]))
        .join('\r\n'))).join('\r\n');

/** Cambia los paquetes de voz que ENVÍA este lado. No manda nada al otro. Llamar solo desde la cola de negociación. */
export async function setVoicePacketMs(pc: RTCPeerConnection, ms: 20 | 40 | 60): Promise<boolean> {
  if (pc.signalingState !== 'stable' || pc.connectionState !== 'connected') return false;
  const remote = pc.remoteDescription!; const local = pc.localDescription!;
  let answer = conPtime(sinCandidatos(remote.sdp), ms);
  if (remote.type === 'offer') {
    // Quien contestó: la respuesta que nos damos lleva el papel DTLS que el otro ya tiene.
    const mine = /a=setup:(\w+)/.exec(local.sdp)?.[1];
    answer = answer.replace(/a=setup:\w+/g, `a=setup:${mine === 'active' ? 'passive' : 'active'}`);
  }
  await pc.setLocalDescription(await pc.createOffer());
  try {
    await pc.setRemoteDescription({ type: 'answer', sdp: answer });
    return true;
  } catch {
    await pc.setLocalDescription({ type: 'rollback' });
    return false;
  }
}
```

Tres trampas:

- La oferta propia sale del navegador sin `tuneOpusSdp`. Pásala por la misma transformación de la llamada (`callSeal.sdp()`), o se perderán los ajustes de Opus y del vídeo sellado.
- Comprueba el efecto en `packetsSent`, no en que la función devuelva `true`.
- Un cambio de red posterior crea otra conexión, que empieza a 20 ms. El controlador tiene que volver a aplicarlo (`moved` en `adapt.ts`).

## Anexo B · Fuentes

Consultadas el 26-dic-2026. Compruébalas otra vez antes de decidir.

- Código: `lib/calls/*`, `lib/calls/seal/*`, `components/terminal/LedgerChatV2.tsx`, `scripts/ui/slow-link.mjs`, `docs/audit/VERIFICATION_2026-12-24_CALL_WEAK_NETWORKS.md`, `docs/audit/VERIFICATION_2026-12-26_LLAMADAS.md`.
- MLow, de Meta: https://engineering.fb.com/2024/06/13/web/mlow-metas-low-bitrate-audio-codec/ · cifras: https://www.infoq.com/news/2024/08/meta-mlow-audio-codec
- DRED en libwebrtc: https://groups.google.com/g/discuss-webrtc/c/dgOqXzxKpLo
- SPED: https://bloggeek.me/webrtcglossary/sped/ · WARP: https://datatracker.ietf.org/doc/draft-uberti-tsvwg-warp/
- WebKit: https://bugs.webkit.org/show_bug.cgi?id=320087 · https://bugs.webkit.org/show_bug.cgi?id=319706
- libopus: https://github.com/xiph/opus · PESQ: https://github.com/ludlows/PESQ
