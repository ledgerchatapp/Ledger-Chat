# Las llamadas de grupo, en un servidor nuestro

31-12-2026. Filas B2-04, B2-05, B2-06 y B2-08 de `docs/plan/soberania/PROMPT_2_INFRAESTRUCTURA_SOBERANA.md`.

**Qué hay.** `relay/sfu/`: el servidor que recibe una vez la voz y la imagen de cada persona y se las pasa a las demás, cerradas como llegaron. Habla las mismas cinco órdenes que el de Cloudflare, así que el navegador no cambia. En un servidor propio (`selfhost/`) entra solo al instalar, sin abrir ningún puerto nuevo.

**Qué no cambia todavía.** ledgerchat.org sigue usando Cloudflare hasta que el operador tenga una máquina que acepte UDP (Railway no lo acepta) y ponga `CALL_SFU_URL` y `CALL_SFU_TOKEN`.

## Lo que se ejecutó

| Qué | Orden | Resultado |
|---|---|---|
| Tres personas, Chrome de verdad, por nuestro servidor | `CLOUD=own PEOPLE=3 node scripts/calls/group-engines.mjs` | Todas las historias bien: tamaños, apagar cámara y micrófono, pantalla, irse y volver, red perdida (0,75 s), servidor que olvida, que no contesta y que desaparece (sigue persona a persona) |
| Cuatro personas, dos procesos, todo por el relay | `CLOUD=own PEOPLE=4 SFU_WORKERS=2 RELAYED=1 …` | Todas bien |
| Tres páginas por coturn, con las órdenes de la app | `scripts/selfhost/three-at-once.mjs`, en local | Dos voces y dos imágenes cada una, solo por el relay |
| Las del propio servidor | `cd relay/sfu && npm test` | 9 de 9 |
| Las de la app | `npx vitest run test/unit/calls test/unit/selfhost test/unit/i18n test/unit/privacy` | 670 de 670 |
| Cuánto aguanta un procesador | `node relay/sfu/bench/many.mjs` | 8 con cámara, 10 %; 50 con voz y 5 hablando, 14 %. Es el trabajo de repartir, sin personas de verdad: la tabla y sus límites, en `relay/sfu/README.md` |

## En Safari y Firefox, en GitHub

Tres personas por nuestro servidor, dos veces (`Sealed calls`, ejecuciones 53034035141 y 53040056737).

| Motor | Primera | Segunda |
|---|---|---|
| Firefox 144 | Todas las historias bien | Todas menos una, que era un error del propio laboratorio |
| Safari (WebKit 26) | Fallan tres: oírse y verse en los primeros segundos, y oírse con la pantalla cerrada. Lo demás, bien | Todas menos la misma del laboratorio. Las tres de antes, bien |

El error del laboratorio: al añadir la hora a cada petición, una de las comprobaciones dejó de reconocerlas. Falló en los dos motores y con los dos servidores. Arreglado. **Por qué Safari falló la primera vez no se sabe:** la máquina de GitHub iba muy justa, y la prueba dice ahora qué vio cada persona si vuelve a pasar.

## Lo que encontró un revisor independiente, y se arregló

Un subagente sin contexto atacó la rama. Nada crítico. Cada arreglo tiene una prueba que antes fallaba.

| Gravedad | Qué | Ahora |
|---|---|---|
| Alta | Una cuenta podía llenar el servidor para todas pidiendo conexiones sin usarlas | 30 por minuto y cuenta, caducan a los 5 minutos, y si está lleno se va la más antigua que nadie usó. Quien está en una llamada no pierde su sitio |
| Alta | Al volver a la versión anterior, el programa decía que había fallado y reiniciaba una parte cada cinco minutos | La versión de antes vive sin esa parte, y se retira |
| Media | Una oferta rechazada ocupaba su sitio media hora | Lo deja en el momento |
| Media | Por el relay se llegaba por UDP a la propia máquina | Solo a los contenedores de las llamadas |
| Media | El final de lo que alguien dijo (2,5 s) se podía repetir en cada conexión nueva | Una sola vez por conexión que releva a otra, y dentro de dos segundos |
| Media | Tras bajar el código, `start` cambiaba de versión sin copia | Se queda la que está hasta `upgrade`, que hace copia |
| Bajas | La clave podía ir sin cifrar a una dirección escrita como número; la misma pista pedida muchas veces; copias y vigilancia paradas entre bajar el código y actualizar; mismo usuario que otras partes en el contenedor único | Arregladas |

Aguantó: 19.938 ofertas alteradas en un minuto, la clave del servidor, las pistas de otras personas, piezas falsificadas, y llegar a las órdenes del servidor o a las bases de datos por el relay.

## No verificado

- Safari en un iPhone. Lo de abajo es el motor de Safari en un Mac de GitHub.
- Más de cuatro personas con navegadores de verdad. Teléfonos de verdad. Una máquina de internet.
- Paquetes de sonido o imagen mal hechos a propósito, ya dentro de la conexión.
- La actualización de una instalación real de antes: aquí, con un Docker que no lo es (`test/selfhost/not-docker.sh`).

## Encontrado de paso

Desde el 11-12-2026 la app no tiene botón para crear un grupo privado, y en una comunidad no hay llamadas. Quien no tenga un grupo de antes no puede empezar una llamada de grupo, ni en ledgerchat.org ni en un servidor propio. La portada dice «From any private group». Es una decisión de producto del operador.
