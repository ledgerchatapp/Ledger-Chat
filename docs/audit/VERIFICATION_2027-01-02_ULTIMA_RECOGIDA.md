# La última recogida: que nadie pierda lo que le escribieron con la app cerrada (2 de enero de 2027)

Filas A1-01 de `docs/plan/soberania/PROMPT_1_MENSAJES_SOBERANOS.md` y R5-01 de `PROMPT_3_MOTOR_EN_RAILWAY.md`, el hueco que `docs/wire/DIA_DEL_PASO.md` dejaba sin cerrar. Revisión interna. **Con `NEXT_PUBLIC_WIRE` apagado, como está ledgerchat.org, nada de esto se ejecuta.**

## El problema

El motor nuevo solo leía lo que ya estaba en el navegador. Lo que alguien recibiera en la red de XMTP con la app cerrada, antes del paso, no llegaba nunca. Medido: 0 de 200.

## Lo que hace ahora

Con el motor encendido, y solo en un navegador que tenga una base antigua de esa cuenta, la app abre el motor antiguo en un worker aparte, recoge lo que falte y se lo da al nuevo. Al abrir, y cada seis horas mientras esté abierta, hasta el **1 de febrero a las 00:00 UTC**. El chat no espera.

| Garantía | Cómo |
|---|---|
| **No sale nada del navegador**, tampoco lo que estaba por enviar, y no se registra ningún dispositivo | `lib/wire/import/only-reads.ts`: cada petición de ese worker pasa por una lista corta de preguntas. Lo que no está en ella no sale, aunque nadie lo conozca |
| **No se escribe nada en la base antigua** | `lib/wire/import/in-memory.ts`: el motor antiguo escribe en memoria y se pierde con el worker. Volver a XMTP encuentra los ficheros como estaban |
| **No dice que está completo si no lo está** | El SDK se calla lo que no pudo traer. Aquí cuenta cada pregunta sin respuesta, y solo da por completa una pasada sin ninguna y sin nada nuevo |
| **La persona se entera** | `components/chat/OldMessagesBanner.tsx`: «Puede faltar algo…», con un botón. Después del 1 de febrero lo dice una vez, sin prometer nada |

Se aparta del diseño de §6.1 en una cosa: aquel abría la base de verdad. En la primera versión, hecha así, un mensaje que estaba por enviar quedaba marcado como enviado, y al volver atrás no salía nunca. Por eso se escribe en memoria.

## Dos fallos de antes, arreglados

- **Un mensaje podía saltarse.** El lector sigue desde la última fila que miró. Si esa fila se borró (un mensaje temporal), SQLite da su número al siguiente, y ese no se leía. Ahora comprueba de quién era la fila (`lib/wire/import/bring.ts`).
- **Un chat privado preguntado solo por su nombre de la red antigua** podía quedarse como estaba la primera vez que se miró, aunque el dispositivo ya hubiera entrado en él (`lib/wire/client.ts`).

## Pruebas

| Qué | Orden | Resultado |
|---|---|---|
| El recorrido, con el SDK 5.2 de verdad en Chrome 159 y una red en miniatura: 200 mensajes en un chat, un grupo y alguien nuevo; volver atrás; otra ventana abierta; sin red; red que falla una de cada tres veces; cortes | `node scripts/wire/last-collection.mjs 12` | 19 de 19. Los 200, una vez y en orden. Ficheros idénticos, byte a byte. 0 escrituras en la red |
| Las piezas: cuándo, qué sale, qué se escribe, desde dónde se sigue | `npx vitest run test/unit/wire/last-collection.test.ts` | 21 de 21. Con seis sabotajes, cada vez cae al menos una |
| Con el motor nuevo de verdad: llega tarde a un chat que ya sigue aquí, y tres veces seguidas | `npx vitest run test/wire` | 47 de 47, cinco veces seguidas |
| Cómo empieza en la app, y el aviso | `test/unit/wire/last-collection-in-the-app.test.ts`, `old-messages-banner.dom.test.ts` | 8 de 8 |

## Sin verificar

- **La red de verdad de XMTP Labs.** La del banco es una imitación de diez métodos. Hace falta una cuenta con historial en ledgerchat.org y mirar qué métodos pide el motor antiguo: si pide uno que no está en la lista, no sale, y eso se nota en que la recogida no termina.
- Un iPhone y un Android. Safari y el recorrido entero con el WebAssembly nuevo los mira GitHub.
- Cuánto tarda con miles de mensajes atrasados. El tope empieza en dos minutos y se dobla si no alcanza, hasta dieciséis.
- La copia de prueba de Railway está en otra dirección y no tiene base antigua: **allí esto no se puede ensayar**.

## Cambia para quien lo use

- Lo que se recoge de alguien nuevo entra como solicitud, sin aceptar.
- «Borrar la copia antigua», en Ajustes, no aparece hasta el 1 de febrero: sin esos ficheros no se puede recoger.
- `@xmtp/wasm-bindings` 1.6.6 está ahora en `package.json`. Es la que el SDK 5.2.0 ya traía, con los mismos bytes. Se va con XMTP (A7-01).
