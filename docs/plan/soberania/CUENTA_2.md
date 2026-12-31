# Cuaderno de la Cuenta 2: todo lo que no es el motor de mensajes

Solo escribe aquí la Cuenta 2. La Cuenta 1 tiene el suyo en `claude/s1-cuaderno`. Lo que hay que hacer está en `PROMPT_2_UNIFICADO.md`, que sustituye a `PROMPT_2_INFRAESTRUCTURA_SOBERANA.md`: las mismas filas con los mismos números, y 39 más.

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

## 31 de diciembre de 2026, carril A, por la tarde y la noche

El operador contesta a D1: **no hay plan B.** Todo sobre servidores nuestros. El Bloque 1 (B1-01 a B1-05) ya no aplica.

| Fila | Dónde | Qué ha pasado |
|---|---|---|
| B2-04, B2-05, B2-06, B2-08 | #1089, en `main` | Las llamadas de tres o más, en un servidor nuestro. Dentro de `selfhost/`; ledgerchat.org sigue por Cloudflare hasta que haya una máquina con UDP (D4, D6) |
| B7-01 | #1090 y #1096, en `main` | ledgerchat.org entera en una máquina vacía con una orden. **Solo vale la de #1096:** la primera, que entró como borrador, podía leer la base de datos de pruebas. Falta ver en verde «The move» |
| B7-02 | #1098, en `main` | Una copia pequeña cada diez minutos en un servidor propio, y la medida dentro de «The move» |
| B3-03 | #1096 | La tabla de países era de Cloudflare y nadie lo había decidido. Sin ella habría entrado todo el mundo. Ahora hay una nuestra |
| B4-03, B6-01 | sin subir todavía | El GIF se carga al tocarlo, y el navegador cuenta a quién piden las páginas de ledgerchat.org. Se sube después de la comprobación del 1 de enero |

**Lo que enseñó**

- `for (const of of …)` compila en todas partes menos en el compilador de Next. `test/unit/ops/next-compiles.test.ts` lo ve en segundos.
- Una versión sin revisar puede dar por buena la base de datos equivocada. Se reconoce por la clave con que entra la app, no por el nombre.
- Un borrador también se fusiona. Lo que no pueda entrar no se sube.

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

## 31 de diciembre de 2026, segunda sesión: ZKPassport, pantallas y velocidad (carril B)

A la vez que la primera, con otros archivos.

| Fila | Dónde | Qué ha pasado |
|---|---|---|
| ZK-01, ZK-02 | #1069, en `main` | ZKPassport no cargaba desde #1049. Una línea en `next.config.js`, y una prueba que cae sin ella |
| ZK-04, ZK-05, ZK-07 | #1070, en `main` | La CI arranca lo que construye. La alarma, `/api/health` y el control tras cada despliegue miran el verificador. En producción, bien a las 18:51 UTC |
| ZK-03 | operador | Una verificación con un documento de verdad. **Nadie la ha hecho** |
| ZK-06 | | Sin empezar |
| UI-01, UI-03 | #1082, en `main` | El censo (54 páginas, 76 hojas y menús) y `alcance.mjs`. Los dos corren en GitHub |
| UI-05 | #1082 | De 29 px para leer un canal con el teclado abierto, a un 35 % del alto o más |
| UI-04, UI-06, UI-07 | #1082 | A medias: Chromium. Falta mirar `/status` en producción, el selector de emojis salta 0,32 la primera vez, y quedan mandos de 34 a 40 px en la cartera y los stickers |
| UI-02 | | 17 superficies sin escena: `scripts/ui/superficies.json` |
| VEL-01 | #1076, en `main` | `chat-speed.yml`, cuatro medidas. Falta la cuenta de 500 chats y 10.000 mensajes |
| VEL-02 | #1097 | La lista se ve sin esperar al motor, y no responde hasta que está. La primera versión respondía, y un revisor sin contexto encontró que perdía una foto y decía «enviado»: se cerró sin llegar a `main` |
| VEL-08 | #1078 y #1095, en `main` | `/scan` a 130 KB, y 124 KB menos antes de ver el chat |

**Lo que cambia respecto a lo que decía el prompt:** está en su parte 1.6. Dos cosas que afirmaba eran falsas (`/scan` y Reown), y las dos por leer un límite o un arnés en vez de medir.

**Avisos para la Cuenta 1**

- #1097 toca `LedgerChatV2.tsx`: la pantalla principal se dibuja también con `client` a `null` mientras el motor abre, dentro de un `inert`. Los efectos ya corrían así; lo nuevo es que se pinta. No quitéis el `inert` sin leer `docs/audit/VERIFICATION_2026-12-31_LA_LISTA_ANTES.md`.
- Pedir una librería dentro de una lista de `import()` (`Promise.all`) la trae entera. `test/unit/perf/only-what-is-used.test.ts` lo para.

**Lo que enseñó la sesión**

- `main` dejó de compilar dos veces en tres horas, por fusionar sin esperar. Una fue un choque resuelto en la web de GitHub; la otra, una variable llamada `of`, que TypeScript acepta y el compilador de Next no.
- Cuarta vez que un revisor sin contexto encuentra un fallo alto en algo que pasaba todas sus pruebas. No se salta.
- Un móvil simulado en la misma máquina baila un 20 % de una vez a otra. Los dos cambios se miden seguidos, o no se comparan.
- El laboratorio entero cabe en una máquina sin Docker: está contado en el Bloque VEL del prompt.

**Por decidir (operador):** D8 y D11, además de las de arriba.
