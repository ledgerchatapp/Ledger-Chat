# ledgerchat.org entera, en una máquina nuestra

31-12-2026. Fila B7-01 de `docs/plan/soberania/PROMPT_2_INFRAESTRUCTURA_SOBERANA.md`. Cómo se hace: `docs/runbooks/mudanza.md`.

**Qué hay.** `selfhost/ledgerchat bring <carpeta de emergencia abierta>` hace ledgerchat.org en una máquina vacía: la app con sus ajustes, su base de datos, el servidor de mensajes, el de avisos y llamadas, y la puerta con sus certificados. `files-home` trae después los archivos de Cloudflare R2 al disco. `set` y `unset` hacen de pantalla de variables. La tabla de países, que hoy la pone Cloudflare, la hacemos con las listas de los cinco registros de direcciones.

**Qué no cambia.** ledgerchat.org sigue en Railway y Cloudflare. Nada de esto se ejecuta solo. Para mudarse hace falta una máquina, y eso lo decide el operador.

**La primera versión de `bring` entró en `main` como borrador (#1090), sin revisar. No se debe usar con datos de verdad.** Vale desde el #1096.

## Lo que se ejecutó

| Qué | Orden | Resultado |
|---|---|---|
| El programa y la conversión, con un Docker que no lo es | `npx vitest run test/unit/selfhost test/unit/storage test/unit/ops test/unit/i18n` | 378 de 378 |
| La puerta de ledgerchat.org, con Caddy 2.10.2 oficial | `caddy validate` | Vale |
| La tabla de países con las listas de verdad de los cinco registros | «The move», ejecución 53030167821 en GitHub | 239 países, 152.461 bloques IPv4 y 137.909 IPv6. Once direcciones conocidas, entre ellas una de cada país cerrado: todas en su país |
| Todo lo que pasa a la app, por el compilador de Next | `npx vitest run test/unit/ops/next-compiles.test.ts` | Bien |
| ledgerchat.org se pierde con gente dentro y vuelve en una máquina vacía | «The move» en GitHub, con esta rama: `test/selfhost/move.sh` | **Pendiente.** La primera se paró al compilar porque a la producción inventada le faltaba un ajuste. La segunda, antes de empezar: la lista de países de África no llegó a tiempo ni de su registro ni de la única copia que se pedía. Ahora se piden a cinco sitios y tres veces. Se apunta aquí lo que salga |

## Cuánto se pierde si esa máquina se rompe (fila B7-02)

Con una copia cada noche, hasta un día. Ahora `backup --every-10-minutes` hace además una pequeña: las bases de datos otra vez y solo los archivos nuevos. Se apoya en la última entera, y `restore` las junta. Si falta la entera, lo dice antes de parar nada.

- El programa, con un Docker que no lo es: tres pruebas en `test/unit/selfhost/program.test.ts`.
- Con uno de verdad, al final de «The move»: se escribe en la base de datos hasta el segundo en que se matan todas las partes, y se mide lo último que vuelve. **Pendiente**, con lo demás de ese ensayo.
- La meta de la fila son 15 minutos en la base y cero mensajes. Lo segundo depende de que cada móvil vuelva a mandar lo que la copia no tenía: es del motor (Cuenta 1) y aquí no se ha medido.
- Solo vale si las copias salen de la máquina (`state/after-copy`).

## Lo que encontró un revisor independiente, y se arregló

Un subagente sin contexto atacó la primera versión. Cada arreglo del programa tiene una prueba que antes fallaba.

| Gravedad | Qué | Ahora |
|---|---|---|
| Crítica | En Railway hay dos bases de datos. Se elegía por el nombre: podía leer la de pruebas y decir que todo estaba bien | Solo la que tiene el usuario, la clave y el nombre con que entra la app. Si ninguna coincide, se para. Dice de qué servicio la leyó, cuántas cuentas hay y la fecha de la última |
| Alta | Una mudanza a medias se podía abrir con `start`, con la base de datos vacía o cortada | Mientras no termina, las demás órdenes se niegan. Se repite `bring` |
| Alta | Lo compilado en el ensayo se usaba el día de verdad aunque los ajustes fueran otros | Se compara todo lo que va dentro. Si algo cambió, se compila |
| Alta | `rotate` cambiaba una copia del secreto que la app no lee: decía que sí, y el de antes seguía valiendo | Cambia el que lee |
| Alta | No había forma de cambiar un ajuste, tampoco los dos frenos de `continuidad.md` | `set` y `unset` |
| Media | Un ensayo tenía las claves de los archivos, los avisos y los correos de verdad | `--rehearsal` las deja fuera |
| Media | Los mensajes del motor propio sin recoger se perdían sin decirlo | Hay que elegir: `--wire copia` o `--no-wire` |
| Media | Con IPv6, Docker da a la puerta su propia dirección: todo el mundo vendría del mismo sitio | La puerta solo escucha en IPv4 |
| Media | Quien entra por la red privada de Apple, por Cloudflare WARP o por Starlink salía en el país de la compañía | Se usan las listas que ellas publican |
| Media | Un archivo a medio escribir en el disco se daba por bueno | Entero o nada |
| Media | `files-home` podía llenar el disco donde está la base de datos | Mira antes si caben, con 5 GB de margen |
| Media | Un móvil podía seguir mandando al almacén viejo después de cambiar | Repite hasta que no llega nada, 16 minutos como poco |
| Media | Las fotos de los estados no se abrían ni se borraban con los archivos en el disco | Sí |
| Bajas | La clave de la base de datos a la vista de otros programas; carpetas abiertas que quedaban tras un corte de luz; un valor sellado en Railway que pasaba por bueno; un ajuste de dos líneas que se perdía | Arregladas |

Aguantó: las reglas de la puerta, que un visitante diga él de dónde viene, los secretos del programa, y que nada secreto quede dentro de lo compilado.

## No verificado

- Con los datos de verdad de ledgerchat.org, y en una máquina de internet con su certificado.
- `files-home` con el R2 de verdad. En las pruebas, un almacén inventado.
- La tabla de países dice dónde está registrada la compañía que tiene la dirección. Casi siempre es el país de la persona, pero no siempre, y puede no coincidir con la de Cloudflare.
- Cuánta gente aguanta una sola máquina.

## Lo que sigue fuera de nuestras manos en esa máquina

La red de XMTP, la de Aztec y la de Ethereum, los avisos de Apple y Google con la app cerrada, el nombre `ledgerchat.org` y la compañía que alquile la máquina. La lista entera: `docs/plan/soberania/`.
