# Nuestro servidor de mensajes: desplegado y atacado (28-dic-2026)

Revisión interna. No sustituye a una externa ni a móviles de verdad.

## Desplegado

El operador lo puso en fly.io con `node scripts/wire/deploy.mjs`: dos máquinas en Fráncfort y su base de datos. La última comprobación de esa orden, desde su ordenador, dice que contesta con su nombre en `wss://ledgerchat-wire.fly.dev/`. Desde donde se escribe esto no se llega a fly.io: **no lo hemos visto nosotros**. La llave está en Railway (se ve el nombre, no el valor). La app sigue en XMTP.

La versión desplegada es anterior a lo que sigue: hay que volver a lanzar la misma orden.

## Atacado

`engine/attack-the-server.sh`, con el servidor real y PostgreSQL 16, en una máquina de dos núcleos. «Antes» es `main` en `7da7b63ab`.

| | Antes | Ahora |
|---|---|---|
| Sesenta desconocidos mandan 23 MB cada uno | 1.362 MB | 0 MB |
| Una persona, sesenta mensajes a medias | 1.777 MB | 9 MB |
| Una persona pide y no recoge | 351 MB, y se queda para siempre | 12 MB, y fuera a los 30 s |
| Conexiones de una cuenta | 400 de 400 | 40 |
| Peticiones atendidas a una cuenta en 6 s | 8.258 | 634. Los demás esperan 18 ms |
| Cambios malos de un grupo de 151 dispositivos, durante 40 s | No se podía ni formar el grupo | 176 mirados. Los demás esperan 10 ms |
| Claves de una persona que se lleva otra | Las 20 | 12 |
| Disco que llena una cuenta | 432 MB | 252 MB al día y por máquina |
| La base de datos se corta y no deja escribir | Echaba a todos cada medio segundo | 58 mensajes dados por guardados, 58 guardados |

Papeles falsos (15), páginas ajenas (5), el chat de otros, un dispositivo retirado, 3.178 mensajes sin sentido y los nombres en el registro: aguantaban antes y aguantan ahora. La tabla completa, con lo que falta: `docs/wire/ATAQUES.md`.

## Que no se ha roto nada

- Todos los tests del motor, y 5.000 mundos simulados con 2.647 copias restauradas: 321.003 mensajes, ninguno perdido. Antes, un mundo de cada diez mil perdía alguno: `docs/wire/ATAQUES.md`.
- Dos personas en la app compilada como en producción: cada mensaje llega en menos de 0,9 s, desde que se pulsa la tecla hasta que la otra persona lo ve. Todo en un ordenador de GitHub, sin internet de por medio.
- El chat de la app sobre este motor: 52 pruebas.
- Dos servidores y uno muere, 4.800 mensajes: mediana 14 ms, 95 de cada 100 en menos de 60 ms. Antes, 18 y 45.
- 10.000 conexiones quietas: 108 MB. Antes, 114.

## Sin verificar

El servidor en fly.io con carga, un iPhone y un Android, y la copia de prueba: está preparada (`docs/wire/COPIA_DE_PRUEBA.md`) y sin crear.
