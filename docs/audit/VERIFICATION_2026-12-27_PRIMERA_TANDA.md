# Verificación, 27 de diciembre de 2026: primera tanda de las dos auditorías

Pedida por el operador. Revisión interna; no sustituye a una externa. Sin transacciones, sin tocar producción y sin tocar claves ni textos legales.

## Qué se cerró

| PR | Qué | Prueba que fallaba antes |
|---|---|---|
| #911 | Next.js 15.5.31, versión de seguridad | `test/unit/security/supply-chain-pins.test.ts` |
| #914 | Los dos planes, corregidos, y su marcador | `test/unit/audit/audit-board.test.ts` (nueva pieza) |
| #915, #920 | La CSP solo deja programas propios; el recolector de avisos contesta 204 (AT-015) | `test/unit/security/csp-report.test.ts` |
| #916 | Fuera `/api/ledger-stream` | `test/unit/security/audit-2026-11-11.test.ts` |
| #918 | G8 rechaza lo que no cabe en el circuito, y una lista de más de 16 países | `test/unit/g8/g8-core.test.ts` |
| #921 | Fuera un registro firmado que no podía escribir (C2-037) | `test/unit/security/audit-2026-10-29.test.ts` |
| #922 | Fuera la capa onion (K7) | `test/unit/security/post-quantum-claims.test.ts` |
| #923 | Una prueba sin reloj; Halmos solo con un programa que acierta una pregunta conocida | Con las dos funciones lentas de antes, falla en 3 de 6 casos |
| #926 | 369 paquetes menos; ninguno de los que quedan cambia de versión | Se comprobó que cada uno encuentra lo que necesita |
| #912, #927 | Motor propio, F0: cifrado e historial en el navegador | `docs/wire/STATUS.md` |

#917 y #924 arreglan comprobaciones del CI. #927 va sobre #925, el motor de otra sesión. #926 y #927 se fusionaron sin esperar a que terminara su CI.

## Suite

Con todo junto en un ordenador: 7.805 pruebas pasan y 7 ficheros no arrancan. Son los mismos 7 que en `main` antes de empezar (`e5f4357`): necesitan el motor de Prisma, que aquí no se puede descargar. En el CI sí corren.

## Lo que se miró y no se cambió

- **El relé de Aztec manda una transacción al segundo nodo si el primero no contesta.** No es un cobro doble: las dos copias gastan las mismas notas y la cartera espera al recibo (`lib/aztec/wallet/after-sending.ts`). Cerrarlo sin más dejaría el nodo de reserva sin uso, porque la cartera se rinde tras tres respuestas y ese nodo entra tras tres fallos.
- **Las cookies `system_handshake` y `wallet-auth`.** Tienen unos 19 lectores, varios en la entrada. No se tocan en la semana del 1 de enero.
- **El orden de los límites al entrar** (`lib/security/signInLimit.ts`). Cambiarlo ayuda a una persona y a la vez deja que otra gaste el cupo de toda su red. Necesita pensarse, no un arreglo rápido.

## Fallos de esta tanda

- #915 dejó en rojo una prueba de `main`: se habían pasado tres ficheros y no el área entera. Lo arregló #920. Desde entonces, la suite entera antes de cada PR.
- #912 trajo una falsa alarma del buscador de secretos, arreglada en #917.
- La primera prueba de cortes del historial no servía: pasaba también con un programa que mentía. Chrome deja seguir un rato al worker que se para. Ahora se mata el navegador entero.

## Sin verificar

Un móvil real, dos personas independientes, un pago, y la entrada, los mensajes y las llamadas a mano en producción después de estos cambios. De las 254 filas de la auditoría total, esta tanda toca unas pocas; ninguna está marcada en el tablero.
