# Cuaderno de la Cuenta 2: todo lo que no es el motor de mensajes

Solo escribe aquí la Cuenta 2. La Cuenta 1 tiene el suyo en `claude/s1-cuaderno`. Lo que hay que hacer está en `PROMPT_2_INFRAESTRUCTURA_SOBERANA.md`, versión 2.

## 31 de diciembre de 2026, primera sesión

| Fila | Dónde | Qué ha pasado |
|---|---|---|
| B0-01 | aquí | Hay Node 22, Docker sin demonio, Rust estable, `s3s-fs` y Chromium. No se llega a `binaries.prisma.sh`, así que las pruebas con Prisma solo corren en GitHub |
| B0-03 | #1065 | La lista de quién nombra el código, y una prueba que no deja entrar a otro |
| B0-04 | #1065 | El día sin nadie corrió por primera vez: 13 de 13 para las personas y **55 intentos de salir del servidor** |
| B2-01, B4-02, B4-06 | #1065 | Fuera la nube de PeerJS, el STUN de Google, el mapa dentro del chat y los iconos de DuckDuckGo |
| B2-03 | #1065 | A medias: STUN propio con una variable. Falta un coturn nuestro y las 60 llamadas |
| B3-01 | #1064 | Cualquier almacén que hable S3 |
| B3-02 | #1064 | A medias: 1.301 archivos contra un S3 real, con cortes y uno estropeado. Faltan los 10.000 |
| B7-03 | #1067 | La carpeta de emergencia, contra un Railway inventado. La cierra el operador, nunca un chat |

**Lo que cambia respecto a lo que decía el prompt**

- PeerJS y Google ya no son una dependencia (2.1).
- GIPHY prohíbe pasar sus imágenes por un servidor propio (B4-03, D7).
- Una fila más de las que no estaban en 2.1: cada servidor nuestro mantenía abierta una conexión con Binance sin que nadie pidiera un precio. Quitada en #1065.

**Avisos para la Cuenta 1**

- `LedgerChatV2.tsx`: #1065 cambia cómo se abre la señal de llamadas. `pickPeerServer` y `relayIsBack` ya no existen: es `peerServerOptions()`, siempre con servidor nuestro.
- Un nombre de fuera nuevo en el código pone en rojo `test/unit/soberania/dependencias.test.ts`: se apunta en `lib/privacy/outside.json` y se lanza `node scripts/soberania/dependencias.mjs`.
- Un archivo del servidor que hace algo fuera solo por cargarse pone en rojo `test/unit/soberania/on-load.test.ts`.

**Por decidir (operador):** D1 (plan B), D2, D3, D4, D5 y D7. Sin respuesta todavía.
