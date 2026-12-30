# «Is this new device yours?»: aceptar y rechazar · 30-dic-2026

Revisión interna, en laboratorio. Nada tocó producción. No sustituye a una externa ni a móviles de verdad.

## Qué pasaba
El operador envió una foto de ledgerchat.org en un ordenador, con dos dispositivos nuevos esperando respuesta: al aceptar, la pregunta fallaba.

Reproducido con el servicio, el hook y la hoja reales, 40 chats y 0,8 s por envío (`test/unit/same-person/answer-with-many-chats.dom.test.ts`). Con el código de `7c6caeb`, 9 de las 11 primeras pruebas fallan.

## Causas, y qué cambia

| Antes | Ahora |
|---|---|
| «Yes, it is mine» esperaba a que lo supieran **todos** los chats. Con uno que no respondía, no terminaba nunca | Se firma, se guarda y la pregunta se va. Los chats se avisan por detrás, 30 s como mucho cada uno, y lo que falte sigue al abrir la app otra vez |
| Con dos dispositivos, la segunda pregunta salía al momento, igual que la primera y con los botones apagados: parecía que el «sí» no había hecho nada | Sale tras 0,6 s, con sus botones, y dice qué dispositivo es (los seis últimos caracteres) |
| «It is not mine» **no expulsaba el dispositivo** hasta haber avisado al último chat. Mientras, seguía leyendo | Se expulsa primero |
| Si no se podía expulsar y se cerraba la app, no se volvía a preguntar: se quedaba dentro | Se pregunta al abrir, directamente en «Remove it» |
| Con dos, si fallaba quitar el primero, la hoja cambiaba al segundo: el segundo intento quitaba **el otro** | El que está en pantalla se queda hasta que se responde |
| Cada aviso enviado volvía por el flujo de mensajes y hacía leer otra vez los dispositivos: 42 lecturas de red con 40 chats | 4 como mucho. Una lectura a la vez |
| Un fallo de red cerraba la pregunta sin respuesta | Se queda |
| Una lectura lenta podía escribir encima de la respuesta | No |
| Con Ajustes abierto en el móvil, la pregunta quedaba **detrás**, y retenía «Send your chat history…», que a los diez minutos cuenta como un no | Encima de Ajustes, debajo del bloqueo de la app |
| Tras decir «no es mío», se preguntaba si enviarle el historial | Recibe un no |
| «Remove it»: rojo sobre tinta, 2,4 a 1 | Secundario, 5,3 a 1, como manda NORMA |

En las hojas de al lado:

- **Aprobar un ordenador** (`LinkedDeviceApprover`). «Decline» mientras se pedía la passkey acababa en «Approved», y a los contactos se les decía que era tuyo. Ahora el no se respeta. Y la hoja se va al tocar «Decline», también sin red.
- **Aprobar un dispositivo que recibe la clave de la cuenta** (`DeviceKeyApprover`). «Not me» (la X) con la passkey en marcha no paraba el envío de la clave, cifrada. El servidor lo rechazaba si el no había llegado antes; si el no se perdía por la red, no. Ahora no sale nada del dispositivo.
- **Comprobar a un contacto antes de pagarle.** La hoja esperaba a que saliera el aviso a esa persona. Ya no.

## Evidencia
- `npx vitest run test/unit/same-person test/unit/link test/unit/ledger-ds test/unit/operator test/unit/i18n test/unit/design test/unit/docs test/unit/sync`: 56 ficheros, 456 pruebas, verde.
- Las pruebas nuevas, sobre el código de `7c6caeb`: 19 fallan. Con el cambio, ninguna.
- Suite entera: 8.714 pasan y 3 ficheros fallan. Los mismos 3 fallan en `7c6caeb` en esta máquina: `route-perimeter` y `user-settings-write` necesitan el cliente de Prisma, que aquí no se puede descargar, y `human-gate-track` da 114 donde pide menos de 114 (ARM).
- `tsc`: sin errores en los ficheros tocados (los demás piden el cliente de Prisma). `lint`, `check:patterns`, `check:copy`, `check:brand` y `check:traceability`: pasan.
- La hoja real en Chrome a 390 px, en español, sobre una capa como la de Ajustes: se ve y se puede pulsar en sus tres estados.
- ledgerchat.org, sin iniciar sesión, solo lectura: 115 direcciones, todas responden menos la del correo de Cloudflare (abajo); sin desborde a 375 px en las cinco páginas miradas.
- `next build` y el resto, en GitHub.

## Sin verificar
- En producción, con la cuenta del operador, y en móviles de verdad.
- Con XMTP real: la red de las pruebas es inventada.

## Para decidir
Decidido el mismo día por el operador: `VERIFICATION_2026-12-30_SOLO_QUIEN_TIENE_LA_CUENTA.md`.
- Cloudflare cambia las direcciones de correo de la web por un enlace que solo funciona con JavaScript (`/cdn-cgi/l/email-protection`, 404 sin él), también en `/child-safety` y `/account/delete`. Se apaga en Cloudflare, Email Address Obfuscation.
