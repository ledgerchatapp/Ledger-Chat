# Verificación, 31 de diciembre de 2026: la foto de un enlace, y con quién puede hablar una página

Parte de las filas B4-04 y B6-01 del prompt 2 de soberanía, y lo que quedaba de B0-04 en un servidor propio. Revisión interna.

## La foto de un enlace

**Antes,** quien recibía un enlace cargaba su foto y su icono desde la web enlazada. Esa web la elige quien manda el enlace, así que un mensaje bastaba para saber la IP de la otra persona. El ajuste lo decía, y venía encendido.

**Ahora** las trae nuestro servidor (`app/api/link-preview/picture`). La web enlazada no ve la IP de nadie ni sabe quién es hasta que esa persona abre el enlace.

**Lo que no arregla:** la web sí ve **cuándo** pregunta nuestro servidor, y eso pasa cuando alguien abre el chat. Quien prepare una dirección para una sola persona puede deducir la hora. Ya pasaba. Se arregla cuando la vista previa la haga quien escribe y viaje dentro del mensaje cifrado, que es la fila B4-04 entera.

La ruta no sirve para otra cosa: direcciones firmadas por nosotros ese día o el anterior, solo mapas de bits, hasta 2 MB, para una página nuestra, y con un máximo de fotos en memoria a la vez. No guarda nada.

## Con quién puede hablar una página

**En un servidor propio, solo con ese servidor:** la página y los programas que deja corriendo, uno de los cuales tiene la clave de los mensajes. Lo impide el navegador. No tiene regla para dos cosas: la conexión de una llamada, y salir a otra página, que la persona ve.

**En ledgerchat.org sigue abierto** a cualquier dirección `https`: hay quien usa su propio nodo de Aztec, y la wallet pregunta a varios. Cerrarlo necesita una lista por página, medida antes.

## Lo que un servidor propio preguntaba solo

El segundo «día sin nadie» vio 11 intentos donde antes había 55, y esta vez con nombres: la vigilancia preguntaba a un nodo público de Aztec aunque allí no hay wallet, y Prisma recibía un aviso en cada arranque. Ninguno de los dos queda (`VERIFICATION_2026-12-31_SIN_TERCEROS.md`).

## Comprobado

| Qué | Cómo |
|---|---|
| La foto llega entera, y la web enlazada no oye nada de la persona | 24 pruebas contra un servidor web real: `test/unit/chat/preview-picture.test.ts` |
| Un SVG o una página disfrazados de foto, un archivo pesado, una dirección sin firmar, caducada o de una red interna, y una redirección hacia dentro, no pasan | En la misma prueba |
| 22 protecciones quitadas a mano, una a una | 22 de 22 las nota alguna prueba |
| La puerta, en un Chrome real | Con ella, fuera no se oye nada. Sin ella se oyen todas las maneras de salir. Sin la de los programas de fondo, se oyen las suyas |
| La puerta y el día sin nadie, con dos personas usando un servidor propio entero | «A server of one's own», en GitHub. **Resultado en el PR** |

## Lo que encontró un revisor que no conocía el razonamiento

Antes de subirlo, y ya arreglado, cada cosa con su prueba:

- **Una sola persona sin cuenta podía llenar la memoria** de un servidor propio pidiendo fotos y no recogiéndolas.
- **Los programas de fondo no tenían ninguna política.** El navegador la toma de su archivo y no de la página, y el de los mensajes podía hablar con cualquiera.
- Un cuerpo comprimido y cortado a la mitad no se contestaba nunca. Una redirección podía mandarnos datos sin límite. Los dos eran de antes, también en la vista previa.
- La firma no caducaba, y se podía usar como almacén de fotos bajo nuestro nombre.
- Diez de catorce protecciones se podían quitar sin que cayera ninguna prueba. La peor, la que mira a dónde lleva una redirección.
- Este informe decía que la web no se enteraba de nada.

## No verificado

- Safari y Firefox.
- Las fotos AVIF y los iconos SVG de una web no se enseñan. La tarjeta sale sin ellos.
- Webs que no contestan a programas: su foto ya no sale, y antes el navegador sí la conseguía.
- El tráfico que gasta ahora nuestro servidor. No está medido.
