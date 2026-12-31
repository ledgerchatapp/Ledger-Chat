# El marcador

La única tabla de números del proyecto. Se actualiza aquí y no se copia en otro sitio. Cada cifra dice cuándo, dónde y con cuántos casos se midió; las de un simulador, un ordenador y un móvil no se comparan entre sí. Las metas son propuestas: las confirma el operador. Método: `docs/plan/PROMPT_NUMERO_UNO.md`, Parte 5.

Última actualización: 30 de diciembre de 2026.

| # | Qué | Hoy | Meta |
|---|---|---|---|
| M-01 | El chat funciona sin la red de XMTP Labs, que cierra el 1-feb-2027 | **Rojo.** La app sigue en XMTP y el motor propio está apagado. «Message engine» volvió al verde el 28-dic a las 21:37 UTC, después de casi un día y 14 ejecuciones en rojo, y lleva tres verdes. En el simulador, 6.000 mundos, 383.483 mensajes y ninguno roto; antes de esos arreglos, uno | Verde en `main`, y lo que pide `docs/wire/DIA_DEL_PASO.md`, antes del 15-ene |
| M-02 | Mensajes perdidos o repetidos entre dos móviles reales | **Nunca.** En navegador, con la red de hoy, 0 de 1.000 (25-dic). En el simulador del motor nuevo, ver abajo | 0 de 1.000 |
| M-03 | Lo que queda tras una semana sin abrir la app en un iPhone sin instalarla | **Nunca** | Vuelve todo, o se avisa antes |
| M-04 | Una copia real de producción, restaurada y comparada | **0.** En local, 3 (24-dic) | 1 |
| M-05 | Minutos hasta que el operador se entera de una caída | **No se entera.** El 25-dic, 233 intentos y ninguno llegó a un aparato | Menos de 10 |
| M-06 | Del enlace al primer mensaje enviado, persona nueva | **Entero, nunca.** Un tramo, en el laboratorio con 300 kbps: 48 s | Mediana de 60 s |
| M-07 | De la tecla a la pantalla de la otra persona | **En móviles, nunca.** Motor nuevo, en un ordenador de GitHub: menos de 0,9 s (28-dic) | Peor 5 % por debajo de 1,5 s |
| M-08 | Vida: avisos de «mensaje enviado» al día, en chats privados | **7,0 de media** en 32 días, entre 0 y 27; 14 de fallo, ninguno desde el 8-dic. No son mensajes: una página avisa como mucho una vez por minuto, los grupos no cuentan y las pruebas del operador sí | Primero, veinte personas que escriban cada día |
| M-09 | Personas que vuelven al día 1, 7 y 30 | **No se mide** | Primero, tener el número |
| M-10 | Llamadas que conectan entre dos móviles en redes distintas | **En móviles, nunca** | 60 de 60 |
| M-11 | PR que se fusionan sin esperar a sus comprobaciones | **25 de 30** con alguna sin acabar, 15 con una obligatoria sin acabar y 6 con una ya en rojo (29-dic; el 28, 25, 17 y 5) | 0 |
| M-12 | Minutos hasta que acaban las obligatorias | **7** de mediana en 30 PR (28-dic). El 23-dic eran 142 | 30: cumplida |
| M-13 | Redibujados del chat al escribir 20 letras | **De 23 a 1** (31-dic, Chromium en laboratorio, ordenador y móvil simulado). `perf-baseline.yml` sigue sin ejecutarse | 70 % menos que la línea base: 96 % en laboratorio |
| M-14 | Sabotajes que notan las pruebas de la app: 20 rutas sin control de sesión y 10 controles de `lib/security` que dicen sí a todo | **30 de 30** (28-dic). Tres solo los notaba una prueba que lee el código; #987 añade la que los ejecuta | 30 de 30: cumplida |
| M-15 | Defectos puestos a propósito que ve el enjambre de agentes (`docs/audit/ENJAMBRE.md`) | **8 de 12** (30-dic, 6 conversaciones en un ordenador). A dos no llegó. No son personas | 10 de 12, con otros doce defectos |

## Cómo se repite

| Medida | Orden |
|---|---|
| M-08 | `node scripts/audit/envios.mjs 31` |
| M-11, M-12 | `node scripts/audit/fusiones.mjs 30` |
| M-01, M-02 (simulador) | `cd engine && cargo run --release -p wire-sim --bin wire-sim <semilla> 2000 900` |
| M-14 | `python3 scripts/audit/sabotajes.py`, en una copia limpia |
| M-15 | `node scripts/enjambre/sala.mjs`, Bloque 2 de `docs/plan/PROMPT_ENJAMBRE.md` |
| M-13 | GitHub › Actions › «Perf baseline» › Run workflow |
| M-02, M-03, M-06, M-07, M-10 | `docs/play/HOJA_DOS_MOVILES.md` |

M-12 tenía una meta de 30 minutos y ya está en 7: **esperar a las pruebas cuesta hoy siete minutos.**
