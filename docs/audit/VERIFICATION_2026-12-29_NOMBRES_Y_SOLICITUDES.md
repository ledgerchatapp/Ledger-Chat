# Nombres y solicitudes · 29-dic-2026

Revisión interna, en laboratorio. Nada tocó producción. No sustituye a una externa ni a móviles de verdad.

## Qué pasaba
El operador envió una foto: al aceptar una solicitud, la app dice «You're now connected with **Ledger User**!». Pidió que las solicitudes y los nombres funcionen, y que cambiar el nombre no tenga fallos.

«Ledger User» es lo que escribe la base de datos cuando una cuenta no ha elegido el nombre antiguo (`User.chatName`). Las solicitudes miraban primero ese campo, así que también salía para quien **sí** tenía nombre en Ajustes (`User.displayName`).

## Causas, y qué cambia

### Un nombre por persona
Cada pantalla tenía su propia regla. Ahora hay una (`lib/chat/public-name.ts`): nombre del documento → nombre de Ajustes → @usuario → nombre antiguo → dirección abreviada. El que guardas tú para un contacto va antes que los tres últimos, solo en tus dispositivos.

| Dónde | Antes |
|---|---|
| Solicitudes, avisos de solicitud, comunidades, historias, búsqueda | Primero el nombre antiguo: un cambio en Ajustes no se veía |
| Lista de chats, búsqueda local, grupos, avisos | Solo el contacto guardado: dirección en la lista y nombre dentro del chat |
| Ficha del contacto | El de su perfil antes que el que tú le pusiste |
| Avisos del sistema | La función de cuando se abrió la app: nombres viejos o direcciones |

### Nombres que cambiaban solos
- **Volvía el anterior.** Tras tres guardados fallidos, el motor de ajustes leía la copia vieja del servidor encima del nombre nuevo.
- **Otro dispositivo lo pisaba.** Los ajustes viajan enteros: un ordenador con la copia vieja cambiaba el fondo y subía también el nombre viejo. Ahora dice qué cambió, y el servidor conserva el resto (`lib/settings/merge.ts`).
- **Un dispositivo nuevo lo borraba.** Si no podía leer los ajustes una vez, guardaba los de fábrica encima.
- **«Se compartirá cuando vuelva la conexión» no era verdad.** Nada lo volvía a enviar. Ahora sí (`hooks/useUnsentProfile.ts`).
- Dos cambios seguidos podían llegar al revés. Van en orden.
- Con dos cuentas en un navegador, los Ajustes de una enseñaban el nombre de la otra, listo para guardarse.
- «Ledger User» o la dirección podían quedar guardados como **tu** nombre. Se limpian solos.
- Buscar o aceptar a alguien sustituía el nombre que le habías puesto. Ya no: `auto` dice de quién es cada nombre (`lib/wallet/localAddressBook.ts`).
- Un ajuste que llegaba mientras escribías borraba lo escrito.

### Solicitudes
- Dos toques seguidos: error 500, o la misma respuesta dos veces.
- Aceptar en dos dispositivos avisaba varias veces a la otra persona.
- Si los dos se añadían, quedaban dos solicitudes esperando. Ahora quedan conectados.
- Un chat que solo abriste tú contaba como «ya conectados»: la otra persona no recibía la solicitud.
- Aceptar una ya rechazada en otro dispositivo decía «conectados».
- Sin conexión decía «No pending requests».
- El contacto nuevo tardaba hasta un minuto en llegar a tus otros dispositivos.
- La campana contaba 50 como mucho.
- La solicitud enseñaba la foto de quien la oculta en Privacidad.

### Otros en el mismo camino
- Una cuenta podía ponerse como nombre antiguo el @usuario de otra.
- El alta mandaba nombre y @usuario juntos sin leer la respuesta: con el @usuario ocupado no se guardaba nada. Ahora se reserva en su paso, y lo dice.
- Buscar «led» listaba a veinte desconocidos sin nombre.

## Evidencia
- `test/live/requests-and-names.live.test.ts`, con las rutas reales y Postgres 16: 34 de 34. En `main` (08c5f54) fallan 30 de las 34; tres de ellas (S1 a S3) piden algo nuevo: que quien no tiene nombre salga con su @usuario.
- `test/unit/settings/name-does-not-revert.test.ts`: 4 de 4. En `main` fallan las 4.
- `test/unit/chat/requests-panel.dom.test.ts` (5), `public-name.test.ts` (15) y `profile-sync.test.ts` (4).
- La app compilada para producción, con Postgres y Redis de verdad, y dos personas en Chromium a tamaño de móvil: 19 comprobaciones. Poner el nombre, enviar la solicitud, verla y aceptarla, cambiar el nombre con el chat de la otra persona abierto, ponerle uno propio, cambiarlo sin conexión y volver a abrir la app. El guion de esa prueba no está en el repositorio.
- La suite completa, ya con #997 dentro: 8.497 pasan, 0 fallan, 118 omitidas (piden red o una base de datos). Tipos y lint sin errores; `check:patterns`, `check:copy` y `check:brand`, limpios.
- Diez pruebas anteriores describían el texto del código viejo o un doble incompleto de la base de datos: se han puesto al día con la misma intención.

## No verificado
- Un iPhone o un Android de verdad, Safari y Firefox.
- La red de mensajes: en la prueba con navegador el cliente de XMTP es de mentira, como en `scripts/ui/calls-two-person.mjs`.
- Traducciones nuevas (dos textos) por hablantes nativos.
- `EVENTS_SSE` en producción: sin él, una solicitud tarda hasta 60 s en encender la campana con la app abierta.

## Al desplegar
Sin migración y sin variables nuevas. Los contactos guardados como «Ledger User» o «Chat 0x…» se arreglan solos cuando se vuelve a ver el perfil de esa persona. Quien no ha escrito ningún nombre sale con su @usuario o su dirección, porque no hay otro que enseñar.
