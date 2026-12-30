# Verificación, 30 de diciembre de 2026: compartir fotos y archivos

Pedido por el operador en el chat ese día. Cierra A-03 de `docs/plan/PROMPT_ANDROID_2026-12-30.md`, a falta de un teléfono. Revisión interna. Sin transacciones, sin tocar claves ni derivación de cuentas.

## Qué cambia para quien usa la app

Desde Fotos, Archivos u otra app se comparte con Ledger Chat: fotos, vídeos, audios y documentos, hasta diez de una vez. Se abre la lista de chats, se elige uno y se toca «Enviar aquí». Nada sale solo. Una foto sola abre antes el editor, como al elegirla en el chat.

En la app de Google Play hace falta la **1.1.2** (código 5). En la web instalada en Android, Chrome lo aplica cuando actualiza la app por su cuenta.

## Qué se ha comprobado

| Qué | Cómo | Resultado |
|---|---|---|
| Una foto con acentos en el nombre y un vídeo de 60 MB, por el worker de verdad | Chrome 159, formulario como el de Android, SHA-256 a la entrada y a la salida | Llegan intactos |
| Nada llega a nuestro servidor | La misma prueba, mirando la red | 0 peticiones con cuerpo |
| Más de diez, sin sitio, uno nuevo encima de otro, a los 30 minutos | `test/unit/chat/share-target.test.ts` | Pasa |
| La app recibe uno y varios, con los mismos tipos que la web | `test/unit/android/project.test.ts` | Pasa |
| El filtro nuevo no trae a la app enlaces que antes no abría | Android no abre un enlace con un filtro sin la categoría DEFAULT. Leído, y el test comprueba que no lleva ninguna | Pasa |

## Límites, dichos

- Más de diez: los demás se quedan fuera y la app lo dice.
- Sin conexión no se envían: esperan media hora en el teléfono.
- El tope de tamaño es el del chat.

## Sin verificar

- **Un teléfono de verdad**: ni compartir, ni un vídeo de más de 60 MB.
- Que los avisos salgan con el nombre de Ledger Chat. Sale de leer `androidx.browser` y falta verlo en un teléfono.
