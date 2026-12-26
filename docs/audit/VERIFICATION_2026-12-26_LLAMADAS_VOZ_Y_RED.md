# Llamadas: la voz con poca señal, y conexiones que se quedaban a medias (26 y 27-dic-2026)

Revisión interna, en el laboratorio. No sustituye a una auditoría externa ni a dos teléfonos reales.

Fases F1 a F5 de `docs/plan/PROMPT_LLAMADAS_V2_2026-12-26.md`. «Antes» es `main` en `92fb82aa`; «ahora», esta rama. Dos personas en la app compilada, en dos navegadores Chrome 159, con PeerJS, un servidor TURN y nuestro servidor de señal de verdad, y llamadas selladas. Las dos personas tienen la misma red: lo que dice una sube por una mala y baja por otra. Las redes son simuladas (`scripts/ui/slow-link.mjs`).

## Lo que se oye

Cinco llamadas de voz en cada red, diez personas escuchando, con la versión de antes y la de ahora a la vez en la misma máquina. Cada casilla: valor del medio, y el peor entre paréntesis.

@@VOZ@@

- **Voz inventada:** la parte del sonido que el navegador se inventa porque no llegó a tiempo.
- **Nota:** PESQ de banda ancha, de 1 a 4,6, comparando lo que oyó cada persona con lo mismo en una red perfecta. Es una nota automática, no un oído.
- **Subida:** lo que la llamada ocupa hacia fuera, con todas las cabeceras.

Las pérdidas de la red vienen en ratos malos de unos 60 ms, como en la radio. Con el otro modelo, el de antes, en el que se pierden unos tres paquetes seguidos duren lo que duren, que castiga a quien manda paquetes largos:

@@VOZ2@@

En vídeo, tres llamadas por red:

@@VIDEO@@

### Qué ha cambiado

1. **Paquetes de voz más largos cuando la red no da para más.** Cada paquete lleva unos 95 bytes que no son voz. Con 60 ms de voz en cada uno en vez de 20 hay 17 por segundo y no 50. Se cambia en plena llamada y la otra app no se entera, así que vale también con versiones antiguas.
2. **Sin paquetes de sondeo en las llamadas de voz.** Chrome mandaba más paquetes, vacíos, cuanto peor iba la red: de 50 a 65 o más por segundo en 3G.
3. **Cada lado le dice al otro cuánta voz pierde**, en vez de esperar al informe del navegador.
4. **Una red que ya tarda 0,9 s en contestar empieza por abajo** y sube si puede.

## Volver después de perder la red

Se corta todo camino con la llamada en marcha y el servidor TURN vuelve al momento. Tiempo sin oír, cinco veces por red:

@@VUELTA@@

Se pide otro camino en la misma conexión antes de marcar una nueva, y la voz que deja de llegar se nota en 1,6 s en vez de en 3.

## Fallos encontrados y corregidos

`scripts/ui/call-storm.mjs` juega historias al azar: dos personas llaman, contestan, cuelgan, silencian, encienden la cámara y pierden la red o el servidor en cualquier orden, y después de cada cosa comprueba que las dos pantallas cuentan la misma llamada, que se oyen, y que al acabar no queda nada abierto. Las mismas 24 historias: **antes acababan bien 16; ahora, 24.**

| Situación | Antes | Ahora |
|---|---|---|
| El teléfono ha dormido y su conexión con el servidor de señal parece abierta y está muerta. Llamas | La otra persona no contesta nunca: se queda en «Calling» | Suena en 2,8 s |
| Lo mismo, y contestas | Se queda en «Connecting» hasta rendirse | Habláis 2,3 s después de tocar |
| El servidor acepta la conexión y no dice nada más | Nada, sin fin | Suena en 7,6 s |
| Tu respuesta se pierde por el camino | Las dos pantallas esperan 40 s y se rinden | Se dice otra vez: 7 s |
| Las dos conexiones con el servidor mueren justo al llamar | Lo mismo | 10,5 s |
| La voz de la otra persona deja de llegar y la conexión funciona | Silencio hasta colgar | Vuelve en 4 a 7 s, sin tocar nada |
| Dos llamadas perdidas, y llamas de vuelta desde el chat | El aviso «2 missed» tapa el botón de llamar 12 s | El botón está libre |
| «Your video is paused» de una llamada que ya acabó | Sigue encima de los botones del chat | Se va con la llamada |

### Uno lo metió este mismo trabajo

Si alguien encendía la cámara mientras se perdía la red, la otra persona podía dejar de oírle hasta colgar. Lo encontró la historia 112 (6 de 6 veces) y está corregido (`answerable`, `lib/calls/sdp.ts`). **Estuvo en producción entre las 21:59 y las 23:28 del 26 de diciembre** (hora de Madrid), porque la rama se fusionó sin terminar (#905) y la corrección llegó con #906.

### Segunda lectura

Alguien que no había visto el razonamiento recibió el cambio con el encargo de demostrar que estaba mal. Encontró once cosas, todas corregidas; las que están en `lib/calls`, con su prueba. Las que más importaban:

- En una red muy lenta (1,6 s de ida y vuelta) la comprobación del servidor cortaba una conexión que funcionaba, una y otra vez, y la llamada se perdía. Ahora espera tres idas y vueltas y pregunta una vez por recuperación.
- Quien llama pedía otro camino a los 8 s sin saber si la otra app lo entiende. Con una antigua, eso podía estropear una llamada que iba a conectar.
- Un solo corte de más de medio segundo paraba el vídeo.
- Un micrófono silenciado con la tecla del portátil se volvía a abrir solo.

Revisó también, sin encontrar fallo: que nadie pueda desviar la voz con los mensajes nuevos (solo se creen el nombre, la clave y los candidatos; el certificado no cambia), y que «Hide my IP address in calls» siga igual.

## Repetido

- Todas las situaciones del banco: voz 34 de 34 y vídeo 34 de 34. La app nueva con la de antes, en los dos sentidos: fallan solo las situaciones que ya fallaban en la de antes.
- Historias al azar con la versión de ahora: @@HISTORIAS@@.
- Los paquetes y el camino de una llamada en marcha, en los motores de Chrome, Safari (WebKit 26) y Firefox 144, en GitHub (`scripts/calls/change-engines.mjs`): bien en los tres, salvo una cosa. En Firefox, si se pide otro camino y nadie contesta, quien preguntó deja de oír por esa conexión. Se marca otra, que es lo que hacía la app hasta ahora.
- Nuestro servidor de señal, en local, con `scripts/calls/check-signalling.mjs`: 5 de 5.

## Interruptores

Encendidos para todo el mundo. Se apagan en Railway, en la web, y volviendo a desplegar:

| | Qué quita |
|---|---|
| `NEXT_PUBLIC_CALL_PACKETS=0` | Los paquetes largos y el quitar los de sondeo |
| `NEXT_PUBLIC_CALL_REPATH=0` | Pedir otro camino en la misma conexión, y marcar otra cuando la voz no llega |

La comprobación del servidor de señal no tiene interruptor.

## Lo que no ha mejorado

@@PEOR@@

- 48 kbps con buena red: la nota automática sube de 4,45 a 4,52. Tienen que decidirlo personas escuchando, y no se ha puesto.
- Voz repetida en cada paquete (RED): no ganó en el laboratorio.
- Mandar menos cuando alguien calla (DTX): ahorra datos y deja ver desde fuera cuándo habla cada persona. No se ha tocado.

## Corregido de lo que se dijo antes

- El plan decía que en P6 el navegador se inventaba el 8,5 % de la voz y que la protección contra pérdidas no funcionaba a 16 kbps. Eso era en una página mínima. En la app funciona, y los números buenos son los de arriba.
- `VERIFICATION_2026-12-24_CALL_WEAK_NETWORKS.md` decía que el tamaño del paquete no se puede cambiar durante una llamada con PeerJS. Sí se puede.

## Sin verificar

- **Ningún teléfono de verdad.** Ni iPhone, ni Android, ni Safari entero (solo su motor, con dos conexiones en una página), ni una red 3G, 4G o 5G real.
- **Ninguna comparación con WhatsApp ni con Telegram.** No se puede decir que sea mejor.
- El servidor de señal de producción sigue siendo el público de PeerJS. Los pasos para poner el nuestro: `docs/runbooks/senal-propia.md`.
- Una historia falló una vez en las pruebas automáticas de #906 (la 14000: una persona no oía a la otra) y no se ha podido repetir aquí en diez intentos. El banco dice ahora qué había dentro de la llamada si vuelve a pasar.
- F6 (oído), F7 (teléfonos), F8 (conectar mientras suena, y sonar con la app cerrada; depende de D-02 y D-06) y F9 no están hechas.
