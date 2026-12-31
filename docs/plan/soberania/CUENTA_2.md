# Cuaderno de la Cuenta 2: todo lo que no es el motor de mensajes

Solo escribe aquí la Cuenta 2. La Cuenta 1 tiene el suyo en `claude/s1-cuaderno`. Lo que hay que hacer está en `PROMPT_2_INFRAESTRUCTURA_SOBERANA.md`, versión 2.

## 31 de diciembre de 2026, primera sesión

| Fila | Dónde | Qué ha pasado |
|---|---|---|
| B0-01 | aquí | Hay Node 22, Docker sin demonio, Rust estable, `s3s-fs` y Chrome. No se llega a `binaries.prisma.sh`, así que las pruebas con Prisma solo corren en GitHub |
| B0-03 | #1065, en `main` | La lista de quién nombra el código, y una prueba que no deja entrar a otro |
| B0-04 | #1065 y #1071 | El día sin nadie: 13 de 13 para las personas desde la primera vez. El servidor intentó salir 55 veces, después 11. Eran Binance, un nodo público de Aztec y Prisma. **El tercero, con #1071 dentro: ninguno.** Orden: el flujo «A server of one's own»; salida en `docs/audit/TABLERO_SOBERANIA-2/salidas/B0-04.txt` |
| B2-01, B4-02, B4-06 | #1065, en `main` | Fuera la nube de PeerJS, el STUN de Google, el mapa dentro del chat y los iconos de DuckDuckGo |
| B2-03 | #1065, en `main` | A medias: STUN propio con una variable. Falta un coturn nuestro y las 60 llamadas |
| B3-01 | #1064, en `main` | Cualquier almacén que hable S3 |
| B3-02 | #1064, en `main` | A medias: 1.301 archivos contra un S3 real, con cortes y uno estropeado. Faltan los 10.000 |
| B4-04 | #1071, en `main` | A medias: la foto de un enlace la trae nuestro servidor. La web aún ve cuándo pregunta. Falta que la vista previa viaje dentro del mensaje, y eso toca el formato: **pido** acordarlo con la Cuenta 1 |
| B6-01 | #1071, en `main` | Hecho en un servidor propio, la página y sus programas de fondo. En ledgerchat.org falta la lista por página |
| B7-03 | #1067, en `main` | La carpeta de emergencia, contra un Railway inventado. La cierra el operador, nunca un chat |

**Lo que cambia respecto a lo que decía el prompt**

- PeerJS y Google ya no son una dependencia (2.1).
- GIPHY prohíbe pasar sus imágenes por un servidor propio (B4-03, D7).
- Tres que no estaban en 2.1: cada servidor nuestro mantenía abierta una conexión con Binance sin que nadie pidiera un precio, y Prisma recibía un aviso en cada arranque. Un servidor propio, además, preguntaba a un nodo de Aztec. Quitadas en #1065 y #1071.
- La alarma del operador (B5-04) ya está escrita y mira más cosas de las que decía el prompt. Falta que el operador confirme que le llega.

**Avisos para la Cuenta 1**

- `LedgerChatV2.tsx`: #1065 cambia cómo se abre la señal de llamadas. `pickPeerServer` y `relayIsBack` ya no existen: es `peerServerOptions()`, siempre con servidor nuestro.
- Un nombre de fuera nuevo en el código pone en rojo `test/unit/soberania/dependencias.test.ts`: se apunta en `lib/privacy/outside.json` y se lanza `node scripts/soberania/dependencias.mjs`.
- Un archivo del servidor que hace algo fuera solo por cargarse pone en rojo `test/unit/soberania/on-load.test.ts`.

- `test/wire/communities.test.ts`, línea 113: falló una vez en #1071 sin que nadie tocase el motor. La cápsula del historial puede llegar antes de que Ben lea, y la comparación no la espera. Es vuestro fichero: **aviso**, no lo he tocado.
- En una máquina de GitHub, algo suyo ocupa a veces `127.0.0.2:443` y el servidor propio no puede abrir su puerta. No es del código. Si se repite en el PR, hay que dar a la puerta una dirección concreta.

**Lo que falta del día sin nadie**

- Dura unos minutos. Las tareas que corren cada seis horas no se han visto.
- Solo es un servidor propio. ledgerchat.org sigue necesitando a XMTP, Railway y Cloudflare.
- Las llamadas de grupo no existen ahí (B2-04 y B2-08).

**Lo que enseñó la sesión**

- Tres veces un revisor sin contexto encontró fallos altos en algo que pasaba todas sus pruebas. No se salta.
- Un programa de fondo toma su política de su propio archivo, no de la página.
- El operador fusiona en cuanto ve una rama en GitHub. Se sube solo lo que se podría fusionar.

**Por decidir (operador):** D1 (plan B), D2, D3, D4, D5 y D7. Sin respuesta todavía.
