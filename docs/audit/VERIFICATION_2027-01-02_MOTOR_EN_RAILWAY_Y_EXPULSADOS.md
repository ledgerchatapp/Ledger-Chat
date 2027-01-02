# El motor en Railway, probado por internet, y quien fue expulsado sigue fuera (2 de enero de 2027)

Pedido por el operador: poner en Railway todo lo que faltaba y articularlo. Revisión interna. **ledgerchat.org sigue en XMTP**: allí no está `NEXT_PUBLIC_WIRE`.

## Lo que hay en Railway desde hoy

| Qué | Cómo está |
|---|---|
| `ledger-wire` | El motor, desde `main` de Ledger-Chat-Wire, con dos réplicas de unos 15 MB. Público solo en `wss://wire.ledgerchat.org/`; los contadores, no |
| `wire-postgres` | Su base de datos, con recuperación a un instante y sin dirección pública |
| La llave del registro de cuentas | Creada en Railway, la misma en cuatro despliegues seguidos. Su mitad pública la dice el servidor al arrancar |
| `ledger-chat-prueba`, `Postgres-prueba`, `Redis-prueba` | La copia de prueba (`docs/wire/COPIA_DE_PRUEBA.md`) |
| La app | El relevo de 30 segundos funciona: por primera vez la versión vieja espera y escribe «Stopped.». `STRICT_START` encendido, y «reiniciar siempre», que se perdió con `railway.toml` |
| El relay | Vuelve a tener su comprobación de salud, `/health` |

## Quien fue expulsado volvía a entrar

Ana, dueña de un grupo, expulsa a Ben en la red antigua desde el móvil. Su ordenador tenía la app cerrada: en sus ficheros Ben sigue dentro. Tras el paso, el ordenador importaba esa lista, el motor se quedaba con lo primero que oía, y al reconectar metía a Ben otra vez. **Visto con el motor de verdad, un segundo después.** No le ha pasado a nadie, porque el motor está apagado en ledgerchat.org.

- **En el motor** (Ledger-Chat-Wire #4): lo que se lee después corrige lo de antes, y nadie entra en un grupo antiguo hasta que la app lo diga.
- **En la app:** lo dice cuando la última recogida llega entera, donde no hay base antigua, o cuando la red antigua ha cerrado (`lib/wire/import/collect.ts`).
- **Si la recogida no termina nunca**, los grupos siguen al cabo de un día con lo que se sabe. Es un equilibrio: en ese caso el fallo de arriba podría darse.

## Pruebas

| Qué | Resultado |
|---|---|
| `wire-app`, dos pruebas nuevas: el ordenador llega antes o después que el móvil; cambia el dueño | 14 de 14. Quitando cada mitad del arreglo, falla al menos una |
| `test/wire/old.test.ts` y `communities.test.ts`, con el motor corregido | Pasan |
| `last-collection.test.ts` y `last-collection-in-the-app.test.ts`: con una parte no basta; con todo, sí; al cabo de un día; con la red cerrada | Pasan |
| «Two people, live», desde GitHub contra la copia y el servidor de Railway: Chromium, Firefox, y Safari (en un Mac) hablando con Chromium | 23 de 23 en cada uno. La mitad de los mensajes, en menos de 1,3 s, 1,9 s y 0,9 s |
| El servidor desde fuera | Saluda a las direcciones buenas, rechaza una página ajena y acepta la conexión ofreciéndole solo `X25519MLKEM768` |

La prueba en vivo no se había lanzado nunca. Falló dos veces antes de pasar, las dos por cosas suyas: pedía una página mientras la app iba a otra, y abría Safari en una ventana privada, donde una página no tiene ficheros.

## No verificado

- Un teléfono real.
- Una ventana privada de Safari: ahí el motor no puede guardar nada y la app solo dice «inténtalo otra vez».
- Las llamadas en la copia: su dirección no está en la lista del relay.
