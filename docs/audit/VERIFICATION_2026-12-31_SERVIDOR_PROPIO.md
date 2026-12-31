# Verificación: Ledger Chat en un servidor propio (31-12-2026)

Pedido por el operador en el chat («Integra todo el prompt de forma perfecta»). Qué parte del prompt es esta: `docs/plan/MATRIZ_PROMPT_MAESTRO_2026-12-31.md`. Guía: `docs/runbooks/servidor-propio.md`. Revisión interna. Sin transacciones, y nada de ledgerchat.org ha cambiado de sitio.

**En una frase:** una orden pone Ledger Chat entero en una máquina, y dos personas entran con invitación y passkey, se escriben, se mandan un archivo y se llaman sin que nada salga a otro servidor. **Falta un servidor alquilado y un móvil de verdad.**

## Qué se ha comprobado

Todo en una máquina Linux sin acceso a Docker Hub. Las imágenes de base se hicieron con los programas de esa máquina: PostgreSQL 16, Redis, Node, Caddy 2.10.2 y coturn 4.6. El código de la app, del servidor de mensajes y del relay es el de esta rama, compilado para producción.

| Qué | Cómo | Resultado |
|---|---|---|
| De nada a funcionando | `selfhost/ledgerchat install` | Sano en 44 s con las imágenes ya hechas. 51 migraciones sobre una base vacía |
| Dos personas en el navegador, una con pantalla de móvil | `scripts/selfhost/two-people.mjs` | 13 de 13: invitación, passkey, mensajes, abrir otra vez, archivo y llamada con sonido en los dos sentidos |
| Nada sale a otro servidor | La misma prueba apunta cada petición y cada relay de la llamada | Ninguno ajeno |
| La puerta, las copias y las cuentas | `test/selfhost/live.test.ts` | 11 de 11, en tres servidores nuevos seguidos: sin invitación no se entra, una firma de ledgerchat.org no sirve, en la base no queda nada legible, la copia se devuelve, y quien se expulsa sale al momento |
| Detrás de otro proxy | Un segundo Caddy delante | 13 de 13. Otro origen recibe 403 en los mensajes |
| Una versión nueva que no arranca | Imagen rota a propósito, con las tablas cambiadas | Vuelve sola a la de antes, con sus tablas |
| La máquina se pierde | Solo con la copia y su llave, en otra carpeta y con volúmenes nuevos | De vuelta en 41 s. Con otra llave, o con la copia tocada, se niega |
| Memoria en reposo | `docker stats` | Unos 600 MB entre todo |
| Lo que haría daño sin notarse | `test/unit/selfhost/` | 35 de 35 |
| Que lo demás sigue igual | `npx vitest run` entero, `tsc`, `next lint`, `check:copy`, `check:brand`, `check:patterns`, `check:traceability`, `license-gate`, `env-inventory --check` | Sobre `main` en `14a36b8`: 9.408 pruebas en verde y ninguna en rojo. Todo lo demás, bien |

El motor que descarga el navegador (WebAssembly) no se puede compilar en esa máquina. La prueba del navegador usó el mismo motor como programa, igual que hace `scripts/wire/two-people.mjs` con `DEV=1`.

## Lo que encontraron las pruebas, y se arregló

| Fallo | Qué habría pasado |
|---|---|
| El relay de llamadas elegía una dirección cualquiera de las que Docker da a la máquina, y rechazaba la suya si era privada | Ninguna llamada conectaba en una red de casa ni detrás de un NAT. La app oculta la IP por defecto, así que todas pasan por él |
| La instalación se cortaba al final | Nadie veía el enlace de la primera cuenta |
| Una variable de la terminal (`JWT_SECRET`, `HOST`) ganaba a la del servidor | Secretos equivocados, sin una palabra |
| Quien se expulsaba podía volver a conectarse durante diez minutos | Ahora cambia la llave de los mensajes y sale al momento |
| Recién arrancada, la app no llega a preguntar a Redis si una sesión está cerrada: la daba por buena, y lo recordaba 15 segundos | **Pasa también en ledgerchat.org** tras cada despliegue. Ahora lo recuerda un segundo (`lib/security/sessionRevocation.ts`), y en un servidor propio el permiso de los mensajes se pregunta además a la base de datos |
| La entrada pedía aceptar los términos de ledgerchat.org | Ahora enlaza a quien lleva el servidor. En ledgerchat.org no cambia nada |

## Sin verificar

- La compilación con las imágenes públicas y el motor en WebAssembly **sí se comprobaron después**, en GitHub: el flujo `selfhost.yml` pasó entero el 31-12-2026 (#1053).
- Las pruebas del servidor instalado se hicieron sobre `03ce4fe`. Después se puso el cambio sobre `14a36b8`, con las pruebas de arriba y sin volver a instalarlo. Lo hace el mismo flujo.
- Un servidor en internet: certificado de Let's Encrypt, DNS y cortafuegos.
- Un móvil de verdad, Safari y Firefox. La passkey de la prueba es la virtual de Chromium.
- `arm64`, una red sin internet, y muchas personas a la vez.
- Los avisos con la app cerrada desde un servidor propio.
- `backup --every-night` (esa máquina no tiene cron) y `--access open`.
- `npm run test:contracts`: esa máquina no puede bajar el compilador de Solidity. Ningún contrato ha cambiado.

## Límites, dichos

- Quien lleva el servidor sabe quién habla con quién y cuándo. La página `/server` lo dice a todo el mundo.
- La web sale del servidor: quien lo lleva podría dar otra. Está dicho en la página y en la guía.
- No hay llamadas de grupo, pagos, app de Google Play ni contacto con otros servidores.

## Para el operador

1. **El nombre.** `TRADEMARKS.md` no deja que otros den servicio con el nombre y el logo de Ledger Chat, y el servidor propio los lleva. O un permiso escrito, o una edición con nombre neutro. No se ha tocado.
2. **La tarjeta de identidad** (`HumanIdCard.tsx`) dice «ledgerchat.org» también en un servidor propio. Es una superficie protegida: se cambia solo si lo pide.
3. **Las páginas legales** no se enseñan en un servidor propio, porque son de otro prestador. Quien lo lleve necesita las suyas (OD-8 para cualquier texto).
