# Tickets: que la respuesta llegue a la persona

2 de enero de 2027. Rama `tickets-world`. Lo pidió el operador: buscar lo que fallara en los tickets antes de anunciarlos.

## Qué fallaba

| Fallo | Qué pasaba | Ahora |
|---|---|---|
| Nadie avisaba a la persona | Quien abría un ticket en la app solo veía la respuesta si volvía a Ayuda | Una notificación que abre su ticket (`lib/support/tell-person.ts`) |
| La pantalla no se enteraba | Con el ticket abierto, la respuesta no aparecía hasta recargar | Aparece sola y lo que se está escribiendo se queda |
| Dos toques, dos tickets | `disabled={busy}` no para dos toques antes del siguiente dibujo | Una referencia que se pone al instante: uno |
| Tocar el aviso no abría su página | Con el chat abierto, `public/sw.js` solo lo traía al frente. También con los avisos del panel del operador y de `/status` | Abre la página del aviso, sin pisar el chat |

## Cómo se ha comprobado

| Qué | Resultado |
|---|---|
| `test/unit/support/live.dom.test.ts`: aviso, respuesta en vivo, borrador, dos toques, sin tickets no hay conexión | 4 de 4 |
| `test/unit/push/local-alert.test.ts`: tocar el aviso con el chat abierto y con su página abierta | pasa |
| Las pantallas de verdad en Chromium, en claro y en oscuro, con un servidor de prueba: abrir con doble toque, responder, ver la respuesta | Un ticket. La respuesta, en pantalla en 27 y 29 ms. Borrador intacto. Sin errores |
| Producción desde el 1 de enero a las 10:40 UTC | El webhook, el panel y el canal de avisos responden 200. Ningún error de soporte en el registro |

Dos pruebas no corren en este equipo, tampoco en `main`, porque falta el motor de Prisma: `push/deliver` y una de `moderation-and-support`. Corren en GitHub.

## No verificado

- La notificación en un teléfono real, y qué hace un iPhone al tocarla con Ledger Chat abierto.
- Que le llegue a quien no tiene las notificaciones encendidas: no le llega. Ve la respuesta al volver a Ayuda.
