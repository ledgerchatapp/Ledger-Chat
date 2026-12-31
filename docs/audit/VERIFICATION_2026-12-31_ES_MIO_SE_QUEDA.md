# «Yes, it is mine» vuelve a salir una y otra vez · 31-dic-2026

Revisión interna, en laboratorio. Nada tocó producción. No sustituye a una externa ni a móviles de verdad.

## Qué pasaba
El operador envió una foto de ledgerchat.org en un iPhone: al pulsar «Yes, it is mine» sale «It could not be confirmed. Try again.» y la misma pregunta, en cada intento.

Antes de aceptar un «sí» solo hace falta saber que quien tiene el móvil es el dueño. Se usaba el camino que abre las claves de la cuenta, y lo que daba se tiraba. Ese camino necesita más cosas que la cara, y si faltaba una el «sí» se perdía sin decir por qué:

| Lo que faltaba | Antes | Ahora |
|---|---|---|
| Un trozo de la app que se descarga al pulsar. Un despliegue lo quita de las páginas que estaban abiertas | Fallaba siempre, hasta recargar | No se descarga nada |
| Nuestro servidor: 503, 429 o sin conexión | Face ID pasaba y el «sí» se perdía. Además se olvidaba la passkey de la cuenta, y la vez siguiente se ofrecían todas | No se le pregunta. Si hay que preguntarle y no contesta, no se olvida |
| El secreto de la passkey (PRF) | Fallaba siempre | No se pide, con la passkey de la cuenta conocida en ese móvil |
| La passkey elegida es de otra cuenta | Fallaba sin decirlo | Lo dice |

`unlockPasskeyFor` (abrir los chats, aprobar un ordenador, la wallet privada) reconoce la passkey propia de la cuenta sin preguntar al servidor. La derivación de la cuenta no cambia, ni `keys.ts` ni `passkey.ts`.

La seguridad de la pregunta es la misma: verificación de la persona con una passkey de esa cuenta, en ese dispositivo. La passkey de otra persona no responde por ti.

## Evidencia
- `test/unit/same-person/yes-with-the-real-passkey.dom.test.ts`, 11 pruebas con la hoja, el hook y el Face ID reales sobre un llavero inventado. Con el código de `6f4049a` fallan 8 con la página abierta durante un despliegue, y 5 sin eso.
- Chromium con una passkey virtual y el servidor contestando 503: acepta, con la passkey conocida y sin ella, y sin ninguna petición al servidor. Con la cara no reconocida, no acepta.
- `npx vitest run test/unit/{same-person,link,g8,settings,i18n,docs,design,security,errors,chat,operator}`: verde menos `route-perimeter` y `user-settings-write`, que fallan igual sin el cambio: aquí no se puede descargar el cliente de Prisma. Otros cinco ficheros que lo importan se pasaron con uno vacío en su lugar.
- `tsc`, `eslint`, `check:patterns`, `check:copy`, `check:brand` y `check:traceability`: sin fallos en lo tocado. `check:chrome` da los mismos 2 avisos sin el cambio.

## Sin verificar
- Cuál de las causas fue en ese iPhone: la foto no lo dice, y el error no se guardaba. Encaja el despliegue: `6f4049a` entró en producción a las 10:40 y la foto es de las 10:53. Ahora la hoja lo dice, y con `/chat?debug=delivery` abierto se ve el error entero. No se envía a nadie.
- Un iPhone de verdad.
- `next build` y la suite entera: en GitHub.
