# Verificación, 30 de diciembre de 2026: avisos con la app cerrada

Decidido por el operador en el chat ese día («procede a construir y articular absolutamente todo»). Cierra A-01 y A-02 de `docs/plan/PROMPT_ANDROID_2026-12-30.md` y N-10 y D-06 de las llamadas, a falta de un teléfono. Revisión interna. Sin transacciones, sin tocar claves de cuentas, producción ni textos legales. Cómo funciona: `docs/protocol/WAKE_SPEC.md`.

## Qué cambia para quien usa la app

| Antes | Ahora, con el relé encendido |
|---|---|
| Con la app cerrada no llegaba ningún aviso, salvo de un chat abierto detrás en otro dispositivo | «Nuevo mensaje» y «Llamada entrante», de personas a las que ya has escrito |
| Ajustes decía siempre que los avisos llegan aunque esté cerrado | Lo dice solo cuando es verdad. Esto cambia ya, también con el relé apagado |
| Una foto, una nota de voz, una respuesta o un sticker en un chat que no estaba abierto no avisaban | Avisan como un texto. También con el relé apagado |

Está **apagado** hasta que el operador ponga un disco y dos variables en el relé: `docs/runbooks/avisos-app-cerrada.md`.

## Qué se ha comprobado

| Qué | Cómo | Resultado |
|---|---|---|
| Dos personas, con la app cerrada, con la app delante, una llamada, y al abrir la app | Dos Chrome 159 y el relé de verdad entre ellos. El servicio push es un sustituto: descifra lo que manda el relé y lo entrega al navegador con la orden de Chrome para pruebas | Delante, nada. Cerrada, «New message» e «Incoming call». Al abrirla, se quitan |
| Nada de lo que va al relé nombra a nadie: ni cuenta, ni buzón, ni texto, ni el código en claro | `test/unit/push/wake/wake.dom.test.ts`, con el relé de verdad | Pasa |
| Silenciar, bloquear, grupos aparte, otra cuenta en el mismo navegador, cerrar sesión, relé que pierde el disco | El mismo archivo | Pasa |
| Cada estado del worker: cerrada, detrás viva, detrás dormida, delante, Safari, llamada perdida | `test/unit/push/wake/worker.test.ts` | Pasa |
| El relé: límites, listas mal hechas, reinicio, robo de un código, qué falta para encenderlo | `relay/test/cases.mjs`, «push: …» | Pasa |
| La web sirve `/wake-sw.js` a todos, sin sesión ni país. Sin esto pasaba por `middleware.ts` como una página | El mismo archivo, contra el `matcher` de verdad | Pasa |
| El cifrado del aviso (RFC 8291) | Lo abre `http_ece`, la librería que usa `web-push` | Correcto |

## Límites, dichos

- El aviso no dice quién escribe: el relé no lo sabe.
- La primera vez que alguien te escribe no suena con la app cerrada. Es a propósito.
- Los dos tienen que haber abierto la app con esta versión y haberse escrito una vez.
- Si lees en el ordenador, el teléfono también avisa.
- El relé y nuestro servidor son de la misma gente. Lo que se podría juntar está en la especificación, §4.

## Sin verificar

- **Un teléfono de verdad.** Tampoco que Google y Apple acepten los avisos del relé, ni cuánto tardan.
- Un iPhone con la web en la pantalla de inicio.
- El disco y las variables en Railway: los pasos salen de su documentación, no se han probado.
- Cuántas personas a la vez. El tope escrito es 50.000 dispositivos y no se ha medido.
