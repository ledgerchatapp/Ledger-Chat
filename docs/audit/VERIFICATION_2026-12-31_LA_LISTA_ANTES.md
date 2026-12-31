# La lista de chats, sin esperar a los mensajes · 31-dic-2026

Revisión interna. Fila VEL-02 de `docs/plan/soberania/PROMPT_2_UNIFICADO.md`.

**Antes,** la lista esperaba detrás de «Abriendo Ledger Chat» a que se abriera el motor de los mensajes. Ya estaba leída del dispositivo y no se enseñaba.

**Ahora** se pinta en cuanto está, y los mensajes se abren mientras tanto.

| Un móvil simulado, el chat entero con su servidor | Antes | Ahora |
|---|---:|---:|
| Hasta ver los chats, si el motor tarda 6 s | 7,1 s | **1,2 s** |
| Hasta ver los chats, con el motor rápido | 1,9 s | **1,6 a 1,7 s** |

La primera fila es la que importa: con una red lenta o un móvil viejo, el motor es lo que más tarda. En producción no está medido cuánto.

## Se ve, y todavía no responde

Es una decisión, y la primera versión no la tenía. Dejaba usar la app mientras se abría, y un revisor que no conocía el razonamiento encontró por qué no se puede: esa pantalla está escrita para cuando ya hay motor. **Una foto elegida un segundo antes de tiempo se perdía, y una grande decía «Archivo enviado» sin haber salido.** También una encuesta, y el aviso de un pago público. Ese PR se cerró sin llegar a `main`.

| Qué hace la persona mientras se abre | Qué pasa |
|---|---|
| Toca un chat | Queda marcado, y se abre solo en cuanto se puede. Si tiene PIN, lo pide |
| Toca otra cosa, también la barra de abajo cuando tapa un chat | Un aviso: todavía se está conectando. No se abre nada |
| Desliza la lista | No se mueve todavía. Se ve la primera pantalla |
| Pulsa «Unirse» en el aviso de una reunión, o contesta a una llamada con un mensaje corto | El mismo aviso. Antes la llamada se colgaba y el mensaje no salía |
| Espera más de 12 segundos | Vuelve la pantalla que explica qué falta, con su salida. La lista no aparece y desaparece |

## Cuándo no se adelanta

Si este dispositivo sabe que el bloqueo de la app está puesto, o no sabe todavía si lo está. Si se acaba de encender desde otro aparato, se entera al llegar los ajustes y entonces tapa la lista, igual que hacía con el chat. Si la lista leída es de otra cuenta, la cuenta es nueva, hay que firmar, algo ha fallado o ya hay un chat abierto. La sesión se confirma antes, como siempre. La regla está en `lib/chat/list-first.ts`, y cómo la usa el chat, en `lib/chat/useListFirst.ts`.

Lo que se pinta es ya lo definitivo: un chat archivado no asoma ni un fotograma, y a quién tienes bloqueado se lee antes de pintar.

## Comprobado

| Qué | Cómo |
|---|---|
| Los tres casos de la tabla, y que lo escrito después llega | Dos personas con el servidor entero, y el motor frenado 6 y 15 segundos |
| Una segunda ventana de la misma cuenta | Una sola transición: espera, lista, lista que responde |
| La barra de abajo sobre un chat, y los ajustes abiertos desde un enlace | En el mismo laboratorio |
| Dos lecturas de un revisor que no conocía el razonamiento | La primera cerró el PR. La segunda encontró nueve cosas menores, siete arregladas y dos escritas aquí |
| 30 pruebas nuevas, y las del chat, el diseño, las llamadas y la operación | `vitest` |
| Nueve protecciones quitadas a mano, una a una | Nueve de nueve las nota alguna prueba |

**Un fallo que ya estaba en `main`,** y se arregla aquí: un archivo de más de 20 MB que no se llegaba a mandar decía «Archivo enviado».

De paso, en los mismos archivos: las reacciones de un mensaje y el botón de volver a llamar responden a 44 píxeles, y se ven igual.

## Lo que esto no dice

- **La meta del móvil, 1 segundo, sigue sin cumplirse.** Lo que queda es código que leer.
- Un chat espera todavía al motor para enseñar sus mensajes, aunque estén en el dispositivo. Es lo siguiente (VEL-03).
- El motor era el propio, como programa y no como WebAssembly, y frenado a mano. Con XMTP, que es lo que usa hoy producción, no se ha medido.
- Chromium, y ningún teléfono de verdad.
