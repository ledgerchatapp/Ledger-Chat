# El 1 de enero, en la prueba del motor propio y en la copia de prueba (30-12-2026)

Revisión interna. Sobre `862261ce3`, con la app compilada, PostgreSQL 16, Redis, nuestro servidor de mensajes y Chromium. El motor es el de WebAssembly, hecho del código. El reloj del servidor, el del navegador y el del servidor de mensajes se movieron tres días con `faketime`, sin tocar el código. La base de datos y Redis se quedaron en la hora real.

## Lo que se encontró

| Qué pasaría | Por qué | Cuándo |
|---|---|---|
| **«Message engine» se pone en rojo** y no vuelve al verde. Es la primera pregunta de la decisión del 15 de enero (`docs/wire/DIA_DEL_PASO.md`) | El trabajo «Two people in the app» entra con una wallet y sin documento. Desde el 1 de enero eso no abre el chat (`ETHEREUM_ACCESS_UNTIL`) y ese trabajo no lleva los interruptores de ledgerchat.org | 1 de enero, 00:00 UTC |
| **En la copia de prueba no entra nadie** sin pasaporte | La guía daba siete variables «y ninguna más», y faltan las dos con las que ledgerchat.org deja chatear sin documento | 1 de enero, 00:00 UTC |
| **La copia de prueba se tapa sola** con «Ledger Chat is under maintenance» | Falta `PERSONHOOD_ID_SECRET`: el estado da por rota la entrada, y a la segunda consulta la app cubre el chat (`lib/status/summary.ts`) | Ya, al minuto de abrirla |

ledgerchat.org no está afectado: tiene los dos interruptores y su secreto (`VERIFICATION_2026-12-25_UNO_DE_ENERO.md`).

## Antes y después, con la misma orden

`scripts/wire/two-people.mjs`, dos personas que se escriben, se quedan sin red, cierran y vuelven:

| Reloj | Variables | Resultado |
|---|---|---|
| 30-12-2026 | Las de la CI de hoy | 14 de 14 |
| 1-1-2027 | Las de la CI de hoy | **Se para en `/connect?verify=1`** |
| 1-1-2027 | Con las dos nuevas de `wire.yml` | 14 de 14 |

`/api/status/summary?lite=1`, preguntado dos veces en un minuto: sin `PERSONHOOD_ID_SECRET`, `maintenance: { on: true, reason: 'critical' }`; con él, `on: false`.

`test/unit/site/test-copy.test.ts` lee la guía y `start.sh`: falla sin el cambio y pasa con él.

## No verificado

- La copia de prueba en Railway: no está creada. Se comprobó la regla que abre el chat, no una entrada completa con los dos interruptores, porque llevan la comprobación de presencia y un programa no debe pasarla.
- Firefox y WebKit en esa fecha.
- Un teléfono real.
