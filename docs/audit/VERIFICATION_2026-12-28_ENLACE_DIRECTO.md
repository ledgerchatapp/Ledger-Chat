# Verificación, 28 de diciembre de 2026: enlace directo entre dos navegadores

Rama `claude/directo-sin-internet` (#964 y los arreglos que le siguen). Especificación: `docs/protocol/DIRECT_SPEC.md`. Revisión interna; no sustituye a una externa.
**No se ha probado en un iPhone real, ni con una cámara o un Wi-Fi reales.**

## Qué se ha comprobado

| Afirmación | Prueba | Resultado |
|---|---|---|
| Dos personas, con los botones reales: se leen los códigos (girados y con ruido), se escriben y hablan por voz y vídeo | `scripts/ui/direct-link.mjs`, Chrome 159, pantalla suelta | Conectados en 1,1 s desde que se ven los códigos; mensajes, dos videollamadas y una de voz |
| Leer la respuesta tarde no rompe nada | Chrome 159: 1, 40 y 100 segundos de espera | Conecta en 10 ms o menos en los tres casos |
| Un código de fuera de la red local, cortado o cambiado se rechaza | `test/unit/direct/code.test.ts`: 20.000 códigos al azar y todos los cortes | Pasa |
| Lo escrito sin enlace llega al volver a conectar | Chrome 159, sobre `lib/direct/link.ts` | Pasa |
| El service worker guarda la página entera o nada | `test/unit/system/sw-build-caches.test.ts` | Pasa |
| En el motor de Safari (WebKit, macOS), y entre ese y Chromium | Trabajo «Direct link», ejecución 52192130445 | Mensajes, dos videollamadas y una de voz, en las tres parejas. Conectados entre 1 y 1,5 s después de verse los códigos |
| La web real, con su servidor apagado a mitad de la prueba | La misma ejecución, `SERVER=<pid>` | La página se abre y todo lo anterior funciona sin servidor |
| Quien no tiene sesión puede abrir `/direct` y `/nearby` | `test/unit/auth/open-pages.test.ts` | Pasa |

## Qué encontró la prueba después de fusionar #964

- `/direct` mandaba a iniciar sesión a quien no tenía: faltaba en la segunda puerta de la app (`components/layout/TitaniumGate.tsx`). A `/nearby` le pasaba lo mismo.
- Si la otra persona cierra Safari de golpe, este lado tarda unos 16 s en decirlo. En Chrome es inmediato.

## Segunda pasada: seguridad y vuelta sola

Tres navegadores Chrome 159 sobre `lib/direct/link.ts`. A habla con B, se corta y se conecta con C.

| Qué se encontró | Antes | Ahora |
|---|---|---|
| Lo que quedó sin entregar a B | Se enviaba a C al conectar | C no recibe nada; en A se borra y se dice |
| La descripción de una llamada, que llega por el enlace | Se aceptaba con cualquier certificado y cualquier dirección | Solo con el certificado del código leído, y sin direcciones |
| 3.000 mensajes seguidos | Se atendían todos | Se atienden 400 cada 10 s |
| Un móvil bloqueado unos 25 s | El enlace se cerraba y había que leer los códigos | Vuelve solo, con lo escrito mientras tanto |
| Sin red, en `/direct` y `/nearby` | El aviso «You are offline» tapaba el botón de colgar | No sale en esas dos páginas |

| Afirmación | Prueba | Resultado |
|---|---|---|
| Bloqueado en plena llamada, vuelve sin leer códigos | `scripts/ui/direct-link.mjs`: se paran todos los programas del segundo navegador unos 40 s | Chrome y Chrome: 0,2 s después de despertar. WebKit: ejecución del trabajo «Direct link» de este PR |
| Las entradas en Ajustes, en el aviso sin conexión y donde el chat no se abre | `test/unit/direct/ways.dom.test.ts` | Pasa |
| Suena y vibra al recibir una llamada, y se calla al responder | `test/unit/direct/screen.dom.test.ts` | Pasa |

## Tercera pasada: dos redes distintas

El operador lo probó con un dispositivo en el Wi-Fi y otro fuera: los códigos se leían y la pantalla seguía pidiendo el código. Ahora, 8 segundos después, el que
leyó la respuesta dice que no están en el mismo Wi-Fi y ofrece repetir. Comprobado con dos Chrome 159, uno de ellos con una dirección que no existe en la red: el
aviso sale, no antes; al repetir en la misma red se conecta, y el aviso no vuelve. Con dos móviles reales, no verificado.

Revisado sin encontrar nada que cambiar: la actividad exportada de Android solo puede preguntar a la persona, el servicio de Bluetooth no está exportado, y los
mensajes de la página se atienden solo si Chrome dice que son de `ledgerchat.org`. Es una revisión propia, no una auditoría externa.

## Qué falta: dispositivos reales

1. En los dos, abrir `https://ledgerchat.org/direct` una vez con internet.
2. Conectar los dos al mismo Wi-Fi y quitarle el internet al router, o usar el punto de acceso de un Android sin datos.
3. Abrir `/direct`, pulsar «Conectar dos dispositivos» y leerse los códigos.
4. Mensajes, llamada de voz y videollamada, en los dos sentidos. Apuntar qué falla y en qué dispositivo.
5. Alejarse hasta que se corte y volver, y también bloquear el iPhone medio minuto: tiene que volver solo. Si no vuelve, «Conectar otra vez».

| Pareja | Mensajes | Voz | Vídeo |
|---|---|---|---|
| iPhone y PC | no verificado | no verificado | no verificado |
| PC y PC | no verificado | no verificado | no verificado |
| iPhone y Android | no verificado | no verificado | no verificado |
| iPhone y iPhone | no verificado | no verificado | no verificado |
| Uno en el punto de acceso del iPhone | no verificado | no verificado | no verificado |
