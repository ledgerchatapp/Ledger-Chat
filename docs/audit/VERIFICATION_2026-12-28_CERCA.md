# Verificación, 28 de diciembre de 2026: mensajes de cerca (Bluetooth, sin internet)

Pedida por el operador. Revisión interna; no sustituye a una externa. Sin transacciones, sin tocar producción, sin tocar claves de cuentas ni textos legales.
Qué es y qué no protege: `docs/protocol/NEARBY_SPEC.md`.

## Qué se ha comprobado

| Qué | Cómo | Resultado |
|---|---|---|
| La malla: repartir, no repetir, topes, cortes, notas dañadas o inventadas | `MeshTest.java`, 18 pruebas (una es de #956), con el código que va en la app y teléfonos en memoria | Pasan. 100 de 100 notas llegan perdiendo una de cada tres tramas |
| El formato de las notas | Vectores cerrados por el programa en Rust de Ledger Zero se abren aquí, y al revés (a mano) | Iguales |
| Dos personas de punta a punta: claves, 200 mensajes desordenados, un tercero que los lleva, cierres a medias, dos ventanas, renovación | `test/unit/nearby/near.test.ts`, con el cifrado y la base de datos reales | Pasan |
| Un mensaje por dos caminos es uno, venga antes el que venga, y también al reabrir la app | `test/unit/nearby/live.test.ts`, con la base de datos del chat | Pasan |
| La pantalla en cada estado, y que por Bluetooth solo van palabras | `test/unit/nearby/screen.dom.test.ts` | Pasan |
| Dos navegadores Chromium **con la red cortada** se escriben en `/nearby` y ven «Entregado» | A mano, con la pantalla, el cifrado y la base de datos reales; en lugar de la app, un sustituto en la página que pasa las notas | Correcto en cinco idiomas, a 360 px, sin errores ni desbordes |
| `/nearby` se abre con el servidor apagado, y `/chat` lleva allí si no se había guardado | A mano, Chromium con `public/sw.js` real, y `test/unit/system/sw-build-caches.test.ts` | Correcto |
| La app compila con el SDK de Android, y sus pruebas y su analizador | Flujo **Android app** de GitHub, en #957 (`a03f76a`) | En verde |

Suite entera en este ordenador: 7.983 pruebas pasan. Fallan las que necesitan el motor de Prisma, que aquí no se puede descargar, y una de esta rama (`one-main`), ya arreglada.

## Fallos encontrados y arreglados aquí

- Una nota pedida y perdida no se volvía a ofrecer. Ahora se repite al minuto y después cada diez.
- Se aceptaba una nota anunciada y no pedida. Ahora no.
- La cuenta de saltos decía quién había escrito y dejaba frenar mensajes ajenos. Se quitó del diseño.
- Al salir la copia por internet, el mensaje cambiaba de número y la respuesta «ha llegado» ya no lo encontraba. Ahora el número de Bluetooth es fijo y aparte se guarda el del chat.
- La copia por internet de un mensaje sellado con la capa poscuántica no se reconocía. Se mira después de abrirla.
- Un contacto podía colar tras una cita algo que no eran palabras (`__THREAD__a__::__CALL_OFFER__::x`). Lo encontró la prueba; ahora se corta donde corta el chat.
- Cada despliegue borra las páginas guardadas, así que sin red `/nearby` no abría hasta visitarla otra vez. Ahora el chat la guarda al abrirse con internet.
- En la app 1.0 se habría ofrecido un botón que no hace nada. Solo se ofrece desde la 1.1.0 (`source=twa-near`).

## Lo que pasó con #955

Se fusionó en `main` siendo borrador y con dos comprobaciones en rojo: el analizador de Android y la prueba que decía que la app pide un solo permiso. En la web no cambió nada. #957 arregla las dos, y también se fusionó como borrador, antes de que acabara su CI. Lo que faltaba (que tras una cita solo pasen palabras, y el destino de «Saltar al contenido» en `/nearby`) va en la rama `claude/cerca-remate`.

En el CI de #957 quedaron en rojo dos medidas de la portada. «Landing in WebKit» ya fallaba antes en otras ramas, en el mismo paso. Lighthouse dio 4.149 ms donde el tope son 4.000; en otra pasada con casi el mismo código dio bien. De esta función la portada solo carga unas líneas: una condición en `lib/edition/play.ts` y una ruta en `ClientLayout`.

## Sin verificar

- **Nada se ha probado en un teléfono.** Ni el Bluetooth, ni el alcance, ni la batería, ni que Chrome abra el canal entre la app y la página, ni el arranque en modo avión.
- Que Google Play acepte los permisos nuevos.
- Muchos teléfonos a la vez en un sitio real.
- Una revisión externa.

## La prueba que falta (dos teléfonos Android, unos 15 minutos)

1. Instalar la 1.1.0 firmada en los dos, con `ANDROID_APP_CERT_SHA256` puesto. Entrar con dos cuentas.
2. Mejor junto con la de `VERIFICATION_2026-12-28_CERCA_ALCANCE.md`, que mide los metros. Ajustes › Mensajes de cerca › Activar, en los dos.
3. Con internet, en el chat entre los dos: información del contacto › Mensajes de cerca, en los dos. Debe decir «Listo: funciona sin internet».
4. Modo avión en los dos y encender solo el Bluetooth. Escribirse en el chat. Debe llegar y decir «Entregado».
5. Cerrar la app del todo en modo avión y abrirla: debe poderse escribir.
6. Quitar el modo avión: no debe aparecer ningún mensaje repetido.
7. Con un tercer teléfono: alejar los dos primeros, y que el tercero vaya de uno a otro.
8. Dejarlo encendido una noche y mirar la batería.
