# Llamada de grupo a través de Cloudflare Realtime (28-dic-2026)

Revisión interna, en el laboratorio. No sustituye a una auditoría externa, a Cloudflare de verdad ni a teléfonos reales.

**Lo que es real aquí:** Chrome 159, una página por persona, la sesión de la app, sus claves, su worker de cifrado y nuestro lado del servidor (`lib/calls/sfu/server.ts`).
**Lo que está imitado:** Cloudflare. En su lugar hay un servidor de vídeo real (mediasoup 3.40) que habla su misma API (`scripts/calls/sfu-lab.mjs`), escrito leyendo su documentación. Los mensajes del grupo los reparte el banco con 60 ms de retraso. Todas las personas comparten los dos procesadores de una máquina.

## Lo mismo, con y sin servidor

| Personas con cámara | | Sube cada una | Lo que se ve | Voz inventada | Procesador (200 % es todo) |
|---|---|---|---|---|---|
| 3 | Persona a persona | 940 kbps | 640×360 a 23,9 | 0,0 % | 108 % |
| 3 | Por el servidor, el mismo tamaño | 795 kbps | 640×360 a 30,0 | 0,01 % | 96 % |
| 3 | Por el servidor, en grande | 2.040 kbps | **1280×720 a 29,8** | 0,00 % | 150 % |
| 4 | Persona a persona | 1.230 kbps | 20,0 por segundo | 0,0 % | |
| 4 | Por el servidor, a 360 líneas | 767 kbps | 640×360 a 29,9 | 0,01 % | 117 % |
| 6 | Persona a persona | 1.080 kbps | 13,5 por segundo | 0,0 % | |
| 6 | Por el servidor, a 360 líneas | 742 kbps | 640×360 a 23,2 | 0,31 % | 175 % |
| 8 | Persona a persona | 490 kbps | 2,6 por segundo | 37,8 % | sin procesador |
| 8 | Por el servidor, a 180 líneas | 235 kbps | 320×180 a 14,9 | 0,19 % | 183 % |

Las filas de 4, 6 y 8 persona a persona son las del informe anterior (`VERIFICATION_2026-12-28_LLAMADA_DE_GRUPO.md`), con el mismo Chrome y la misma máquina.

- Con el servidor, lo que sube cada persona **no crece** con cuántas hay.
- Cuatro minutos seguidos, tres personas: 0,01 % de voz inventada, y ningún corte.
- **Dónde deja de valer esta máquina:** cuatro a 720 líneas (17 imágenes por segundo), ocho a 720 (3,9, y la voz se guarda 1,9 s) y diez a 180 (la voz se guarda 1,5 s). Ahí falta procesador: una sola máquina hace de todos los dispositivos. Más de ocho con cámara **no está verificado**. Doce solo con voz se oyen entre sí (0,08 % inventada), también con la máquina al límite.

## Lo que pasa en la llamada (tres personas, todo en verde)

| | Medida |
|---|---|
| La cámara encendida llega a los demás | en 0,3 a 0,5 s |
| La pantalla y la cámara de quien la comparte llegan a la vez | en 0,8 a 1,8 s |
| Un tamaño que nadie muestra no se fabrica | de 2.040 a 230 kbps |
| Con la llamada minimizada se sigue oyendo | sí |
| Alguien se va: los demás se siguen oyendo, con clave nueva | sí |
| Cambio de red: tiempo sin que oigan a esa persona | **1,7 a 2,1 s** (persona a persona, unos 5 s) |
| El servidor olvida lo que manda alguien | vuelve solo en 11 s |
| La API no contesta durante diez segundos | nadie lo nota |
| El servidor cae entero | sigue persona a persona, 8 a 20 s después |
| Una de cuatro con la app de antes | se ven y se oyen todas |

## En los tres motores (máquinas de GitHub, tres personas, cámara dibujada)

| | Chrome | WebKit, el de Safari | Firefox 144 |
|---|---|---|---|
| Todos los pasos de la llamada | sí | sí | sí, con lo de abajo sin resolver |
| Fabrica la cámara en tres tamaños | 1280×720 a 30 | 640×360 a 21 a 28; el grande a ratos | 1280×720 a 17 |
| Voz inventada | 0,00 % | 0,00 % | 0,00 % |
| Tras un cambio de red no se le oye | 2,1 s | 2,3 s | 1,2 s |

- Es el motor, no un iPhone ni un Firefox instalado. Las imágenes por segundo son las de esas máquinas.
- **Firefox, sin resolver:** en dos de cuatro pasadas, mientras una persona compartía la pantalla, a la tercera le llegó la voz de todas y ninguna imagen. Puede ser la máquina, que ya no daba para más de 17 imágenes por segundo, el servidor imitado o el navegador: no se sabe. En Chrome y WebKit no ha pasado.

## Mala red (la primera persona; las otras dos, bien)

| Red | Lo que oye esa persona | Las otras dos entre sí |
|---|---|---|
| 4G saturado (1 Mbps de subida, 3 de bajada) | 1,2 % inventada, y las ve | igual que antes |
| Mal 3G (200/350 kbps, 3 % de pérdida) | 1,6 % inventada | igual que antes |
| Límite de cobertura (60/90 kbps, 5 % de pérdida) | **4,8 y 24,3 %**: se corta | igual que antes |

En el límite de cobertura dos voces no caben con holgura en lo que baja. No pasa la prueba y así queda escrito.

## Lo que se corrigió al medir

1. **1 Mbps de relleno.** Con los tamaños ofrecidos de mayor a menor, Chrome llena la subida hasta el objetivo del mayor. Ofrecidos de menor a mayor: de 3.110 a 2.030 kbps, con la misma imagen.
2. **Reparaciones en cadena.** Un fallo al recibir hacía cambiar de sitio a esa persona, y eso obligaba a las demás a repetir. Ahora se rehace solo lo que baja.
3. **La mala red de una persona paraba las cámaras de las demás.** El servidor contesta a la voz con la pérdida de quien peor la recibe, y se tomaba por la propia.
4. **El volumen de cada voz iba a la vista del servidor** en una marca del navegador (`ssrc-audio-level`). Se quita de la oferta.

5. **Firefox no decía que una conexión había terminado** cuando se le preguntaba por ella, y se tardaba 10 s en rehacerla: ahora 1,2 s.
6. **Safari no deja sonar nada antes de abrir el micrófono**, tampoco el silencio con el que se empieza: ahora se intenta hasta que puede.

## Tests

- `test/unit/calls/sfu`: 38, del servidor, los tamaños, el worker con sus flujos, las claves entre personas y las dos conexiones.
- `call-seal.yml` pasa la misma llamada de tres en Chrome, WebKit y Firefox, en cada PR que toque estos ficheros. Solo la de Chrome es obligatoria. En Firefox sigue en rojo un paso anterior a este PR («Packets and path of a running call»).

## No verificado

- **Cloudflare de verdad.** Falta la app del operador. `scripts/calls/check-sfu.mjs` lo comprueba sin gastar nada, y `CLOUD=real` pasa la llamada entera.
- Un teléfono, una red móvil real, Safari en un iPhone o un Mac, y la batería.
- Una página en segundo plano más de 30 s con la cámara apagada: el servidor puede olvidar la imagen negra. Está previsto (al encenderla se abre de nuevo), pero no se ha visto pasar.
- Comparación con otras apps: ninguna. No se afirma que sea la mejor.
- Revisión externa del cifrado: ninguna.

## Para repetirlo

```text
npm install --no-save playwright mediasoup@3.40.0 sdp-transform@3.0.0
CLOUD=1 PEOPLE=3 node scripts/calls/group-engines.mjs
CLOUD=1 PEOPLE=6 LINES=360 ONLY=measure SECONDS=12 node scripts/calls/group-engines.mjs
CLOUD=1 PEOPLE=3 ROAD=P5 node scripts/calls/group-engines.mjs
CLOUD=1 PEOPLE=4 OLD=<otra copia> node scripts/calls/group-engines.mjs
```
