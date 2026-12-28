# Quien entra en una comunidad cifrada escribe al momento · 28-dic-2026

Revisión interna, en laboratorio. Nada tocó producción. No sustituye a una externa ni a móviles de verdad.

## Qué pasaba
El operador envió una foto: una persona entra en una comunidad de dos miembros, escribe «alo» y se queda en «Waiting to send». Reproducido con el SDK real:

| Situación | Antes |
|---|---|
| Alguien de dentro tiene la app abierta | Entra en 1 s y escribe |
| Nadie de dentro la tiene abierta | No entra, y no puede escribir |

En MLS solo añade a alguien un dispositivo que ya está dentro. No es un fallo de la red: es el límite R2 de `docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md`.

## Qué cambia
Hasta que la dejan entrar, esa persona escribe en un grupo MLS suyo («puerta») con todos los miembros. Se puede crear aunque no haya nadie: las claves de cada uno están en la red. Todos leen el canal y las puertas como una sola lista.

- Solo valen los mensajes de quien hizo la puerta, y solo si el servidor lo tiene como miembro.
- Solo quien la hizo puede cambiar quién está o su nombre (grupo de solo administradores).
- Antes de cada mensaje se ajusta a la lista del servidor. Si no se puede sacar a quien ya no es miembro, no se envía.
- El servidor no guarda ni conoce ninguna puerta. Quién es miembro lo sigue decidiendo él, como hasta ahora.
- Las versiones anteriores de la app no la enseñan en Chats, pero tampoco leen lo que se escribe en ella hasta que se actualizan.

## Otros fallos encontrados y arreglados
- Escribir nada más entrar, antes de que la app buscara el canal, daba un error en rojo y no se reintentaba.
- El dispositivo que espera se contestaba a sí mismo como «tu otro dispositivo».
- Lo que esperaba para salir se perdía al recrear el canal.
- En un grupo, un mensaje dado por «no enviado» que salía después lo leían todos menos quien lo escribió, hasta volver a abrir la app. Lo encontró el CI de este PR (`every-message`, grupo, semilla 37), y el día anterior el de la rama `claude/wave-103-grupos` (semilla 34).

## Evidencia
- `scripts/xmtp/community-door.mjs`: SDK 5.2.0 en Chromium, red en miniatura, 17 comprobaciones con seis personas y un segundo teléfono. Entrar sin nadie, dos personas fuera que se leen, el dueño que abre después, quien llega más tarde, quien es expulsado, y un intruso.
- `test/unit/communities/door.test.ts` (14) y `reader-waiting.dom.test.ts` (9: la pantalla real).
- `scripts/xmtp/every-message.mjs` en chats y en grupo: sigue llegando todo una vez.

## No verificado
- Dos teléfonos reales y la red de producción.
- Nuestro motor propio (`lib/wire`): usa las mismas llamadas, sin prueba de extremo a extremo.
- Una comunidad de más de 250 personas: la puerta lleva a 250, primero a quien la dirige.
- Lo escrito antes de entrar sigue llegando solo cuando alguien de dentro abre la app.
