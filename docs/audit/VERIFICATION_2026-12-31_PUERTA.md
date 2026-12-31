# Verificación, 31 de diciembre de 2026: la foto de un enlace, y con quién puede hablar una página

Parte de las filas B4-04 y B6-01 del prompt 2 de soberanía. Revisión interna.

## La foto de un enlace

**Antes,** quien recibía un enlace cargaba su foto y su icono desde la web enlazada. Esa web la elige quien manda el enlace, así que un mensaje bastaba para saber la IP de la otra persona y cuándo estaba leyendo. El ajuste lo decía, y venía encendido.

**Ahora** las trae nuestro servidor (`app/api/link-preview/picture`). La web enlazada solo habla con él, y no sabe quién ha recibido el enlace hasta que esa persona lo abre.

La ruta no sirve para otra cosa: solo direcciones que nuestro servidor ha firmado, solo mapas de bits, hasta 3 MB, 90 por minuto, y con la misma salida segura que ya usaba la vista previa. No guarda nada.

## Con quién puede hablar una página

**En un servidor propio, solo con ese servidor.** Lo impide el navegador, aunque se equivoque nuestro código o alguien consiga meter algo en la página.

**En ledgerchat.org sigue abierto** a cualquier dirección `https`: hay quien usa su propio nodo de Aztec, y la wallet pregunta a varios. Cerrarlo necesita una lista por página, medida antes.

## Comprobado

| Qué | Cómo |
|---|---|
| La foto llega entera, y la web enlazada no oye nada de la persona | Contra un servidor web real: `test/unit/chat/preview-picture.test.ts` |
| Un SVG o una página disfrazados de foto, un archivo pesado, una dirección sin firmar o de una red interna no pasan | En la misma prueba |
| Diez protecciones quitadas a mano, una a una | 10 de 10 las nota alguna prueba |
| La puerta, en un Chrome real | Ocho maneras de salir. Con ella puesta, fuera no se oye nada; sin ella, se oyen las ocho |
| La puerta, con dos personas usando un servidor propio entero | Paso nuevo en «A server of one's own», en GitHub. **Resultado en el PR** |

## No verificado

- Safari y Firefox.
- Las fotos AVIF y los iconos SVG de una web no se enseñan. La tarjeta sale sin ellos.
- Las llamadas no pasan por esta puerta: los navegadores no tienen esa regla para WebRTC.
- Nuestro servidor gasta ahora el tráfico de esas fotos. No está medido.
