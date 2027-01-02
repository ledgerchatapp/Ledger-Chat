# El motor, en un solo sitio (1 de enero de 2027)

Pedido por el operador. El motor de mensajes se sacó el 31 de diciembre a [Ledger-Chat-Wire](https://github.com/ledgerchatapp/Ledger-Chat-Wire), con su historial, para que alguien de fuera lo pueda leer sin 5.600 ficheros alrededor. Mientras hubiera dos copias, un arreglo de seguridad podía quedarse en una. Revisión interna.

## Qué cambia

- `engine/` ya no está aquí, ni `infra/wire` salvo un fichero. `scripts/wire/source.txt` dice **un commit** de Ledger-Chat-Wire, y `scripts/wire/source.sh` lo trae a `wire/`, que git no mira. El número de un commit es la huella de todo lo que lleva: nadie puede cambiar lo que se trae.
- Lo usan la imagen de la app, los servidores propios, el despliegue en fly.io y GitHub. **La producción de hoy no lo toca:** con `NEXT_PUBLIC_WIRE` apagado, Docker ni pide el código.
- Cuatro ficheros siguen también aquí, porque hacen falta sin red o son las dos caras de una llave. «Message engine» comprueba en cada cambio que son los mismos, y que el commit está en `main` de allí.
- Cambiar de versión es una orden: `scripts/wire/source.sh use <commit>`.
- Las reglas, los ataques, el simulador y el motor en tres navegadores se prueban allí. Aquí quedan las pruebas de la app, del agente y del historial antiguo sobre la versión elegida.

Con la versión nueva entran el registro de cuentas (apagado: ni la app ni el servidor tienen su llave) y una regla que sí actúa: no se escribe a un dispositivo que su cuenta ha dado de baja, mientras siga en el grupo.

## Lo que se encontró

| Fallo | Dónde | Arreglo |
|---|---|---|
| Al poner una copia de un servidor anterior al registro de cuentas, `after-restore.sql` se paraba con un error, a medio camino | En Ledger-Chat-Wire desde el 31 de diciembre. Aquí no llegó a estar | [Ledger-Chat-Wire #2](https://github.com/ledgerchatapp/Ledger-Chat-Wire/pull/2), con su prueba |
| Una carpeta sin su propio git, dentro de este repositorio, contesta con el commit de este | `source.sh`, antes de publicarlo | Se le dice siempre cuál es su git. `test/unit/wire/source.test.ts` |

## Pruebas

| Qué | Resultado |
|---|---|
| `test/wire`, con el motor y el servicio compilados de la versión elegida | 71 de 71 |
| `test/unit/wire/source.test.ts`: otra versión encima, una copia cambiada, un commit fuera de `main`, medio número, cambios de alguien sin guardar | 6 de 6 |
| `deploy.mjs`, contra un `fly` de mentira; y su descarga de verdad, desde una carpeta vacía | Pasa |
| Batería entera, 9.775 pruebas, comparada con `main` | Los mismos 15 ficheros fallan en los dos sitios: en esa máquina no se puede generar el cliente de Prisma. Los pasa GitHub |
| Los controles de patrones, licencias, textos, marca y restos de fusión | Pasan |

Las imágenes de Docker no se pueden construir en esa máquina. En GitHub, con el primer commit del PR (`ed6c8ca`), se construyeron la de producción, que con el interruptor apagado no pidió el código del motor, y las de un servidor propio, que lo trajeron. También pasaron los dos en el navegador con el motor encendido, el historial antiguo en los dos navegadores y el agente en Linux y Windows.

## Lo que no coincide

> **Arreglado el 2 de enero de 2027** ([Ledger-Chat-Wire #6](https://github.com/ledgerchatapp/Ledger-Chat-Wire/pull/6)). Era clang: SQLite está en C, y aquí lo compila clang 14 y allí lo hacía el 18. Ahora allí usan la receta de la app, y sus dos ordenadores dan las huellas que ya había dado la imagen de la app con el mismo motor (#1126): `66a4f4d5…` para `wire_wasm_bg.wasm`. «Message engine» construye las dos en cada cambio y las compara. Lo de abajo queda como estaba escrito.

El motor que hace la imagen de la app **no tiene los mismos bytes** que el que hace GitHub en Ledger-Chat-Wire, con el mismo commit: la versión es `5598c389cbd21bfc` aquí y sería `8ceee0a7f71fc1dd` allí. Los dos pasan sus pruebas. Allí dos ordenadores con la misma receta sí dan los mismos bytes, así que lo que cambia es la receta: aquí es Debian dentro de Docker y allí es Ubuntu. Lo más probable es la versión de clang; no está comprobado. Hasta arreglarlo, quien quiera comprobar el programa que sirve la app tiene que construir la etapa `wire-engine` de este `Dockerfile`, y no fiarse de las huellas de allí. «Message engine» dice desde ahora las de aquí.

## Sin verificar

- En un servidor propio, poner una copia y la imagen de un solo contenedor con el código traído. El trabajo «Installed, used and looked after» se para antes, en la llamada de tres: se oye y no se ve (0 imágenes). Es el mismo fallo, con las mismas cifras, que tiene `8aab1ad`, lo último fusionado en `main` (#1101). Este PR no lo toca.
- El despliegue en fly.io desde Windows con el código traído. La orden es la misma, y se para sin gastar nada si no puede traerlo.
- Que Railway pueda salir a github.com al construir la copia de prueba. Con el interruptor apagado no le hace falta.

## Para el operador

1. Fusionar primero [Ledger-Chat-Wire #2](https://github.com/ledgerchatapp/Ledger-Chat-Wire/pull/2). Hasta entonces «The version of the engine» sale en rojo, a propósito: el commit elegido todavía no está en `main` de allí. Con un commit de fusión y no con «squash», que le cambiaría el número.
2. Este PR.
3. El servidor desplegado es anterior a todo esto: `node scripts/wire/deploy.mjs` cuando toque. Hace falta también `git` en el ordenador.
