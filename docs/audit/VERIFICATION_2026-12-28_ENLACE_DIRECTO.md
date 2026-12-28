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

## Qué falta: dispositivos reales

1. En los dos, abrir `https://ledgerchat.org/direct` una vez con internet.
2. Conectar los dos al mismo Wi-Fi y quitarle el internet al router, o usar el punto de acceso de un Android sin datos.
3. Abrir `/direct`, pulsar «Conectar dos dispositivos» y leerse los códigos.
4. Mensajes, llamada de voz y videollamada, en los dos sentidos. Apuntar qué falla y en qué dispositivo.
5. Alejarse hasta que se corte, volver y «Conectar otra vez»: lo que quedó sin entregar tiene que llegar.

| Pareja | Mensajes | Voz | Vídeo |
|---|---|---|---|
| iPhone y PC | no verificado | no verificado | no verificado |
| PC y PC | no verificado | no verificado | no verificado |
| iPhone y Android | no verificado | no verificado | no verificado |
| iPhone y iPhone | no verificado | no verificado | no verificado |
| Uno en el punto de acceso del iPhone | no verificado | no verificado | no verificado |
