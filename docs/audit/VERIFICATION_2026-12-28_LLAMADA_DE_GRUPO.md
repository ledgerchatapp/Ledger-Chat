# Llamada de grupo: pantalla compartida y reparto de la imagen (28-dic-2026)

Revisión interna, en el laboratorio. No sustituye a una auditoría externa ni a teléfonos reales.

«Antes» es `main` en `77dbbb0e`; «ahora», esta rama. Chrome 159 real, una página por persona, la sesión de la app (`lib/calls/group-call-session.ts`) y un relay real (coturn). Los mensajes del grupo los reparte el banco con 60 ms de retraso. **Todas las personas comparten una sola máquina de dos núcleos**, así que con muchas se mide también esa máquina. La cámara es la de prueba de Chrome.

## Cuántas personas

| Personas, todas con cámara | | Subida de cada una | Imágenes por segundo que se ven | Voz inventada |
|---|---|---|---|---|
| 4 | Antes | 2.620 kbps | 29,9 | 0,0 % |
| | Ahora | 1.230 kbps | 20,0 | 0,0 % |
| 6 | Antes | 1.470 kbps | 9,3, alguna parada | 10,0 % |
| | Ahora | 1.080 kbps | 13,5 | 0,0 % |
| 8 | Antes | 650 kbps | 2,7, varias paradas | 44,7 % |
| | Ahora | 490 kbps | 2,6, alguna parada | 37,8 % |
| 8, solo voz | Ahora | 280 kbps | | 0,1 % |

Con ocho cámaras la máquina se queda sin procesador en los dos casos (56 imágenes que comprimir y 56 que abrir a la vez): **ocho con cámara no está verificado**. Con seis sí, aquí.

La imagen completa (960 × 540) llega a los 2 s de conectar. En una primera versión de esta rama tardaba unos 14 s: el navegador arranca creyendo que hay poca red. Ahora empieza con pocas líneas y con el caudal entero (`atFirst`).

## Lo que pasa en la llamada (cuatro personas, todo en verde)

- La pantalla compartida llega entera a las otras tres (1280 × 720, la de prueba de Chrome), la voz sigue y a todas se les dice que es una pantalla.
- Quien entra mientras se comparte la ve. Al terminar, la cámara vuelve sola.
- Quien minimiza la llamada no recibe ninguna imagen, y las demás la siguen viendo; al mirar otra vez, vuelve.
- Un micrófono que se va se abre de nuevo. Quien recupera la red vuelve a estar con todas.

## Entrar

Seis personas, solo voz, la última entra con las otras cinco ya dentro. Tiempo hasta estar conectada con todas:

| | Antes | Ahora |
|---|---|---|
| Todas las direcciones del relay contestan | 0,7 s | 0,6 s |
| Una no contesta (un hotel, una oficina) | **8,5 s** | **1,1 s** |
| Una no contesta y cada mensaje del grupo tarda 600 ms | **10,0 s** | 2,7 s |

Cada lado esperaba 4 s a que contestaran todas. Basta con la primera, y 250 ms más por si llega otra (`gathered`, `lib/calls/group-call-session.ts`).

## Cambiar de red en plena llamada

El camino de una persona muere sin avisar, como al salir del alcance del Wi-Fi, y al instante hay otro. Tiempo hasta que se la oye otra vez, con mensajes del grupo que tardan 300 ms:

| Personas | Antes | Ahora |
|---|---|---|
| 2 | sin medir | 4,3 s |
| 4 | **19,8 s** | **4,9 s** |
| 6 | sin medir | 6,2 s |

De una vez a otra cambia hasta un segundo, según en qué momento cae la comprobación. Antes se esperaba a que el navegador diera la conexión por perdida. Ahora, si 3 s no llega nada de nadie, este dispositivo vuelve a entrar (`lostRoad`, con la detección de las llamadas de dos, `lib/calls/network.ts`). Si solo calla una persona, el camino perdido es el suyo y se la muestra como desconectada. En 3G buena, 3G mala y borde de cobertura no salta por error.

## Con la app de antes

Dos personas con la versión nueva y una con la anterior: la anterior ve la pantalla en el sitio de la cámara (1280 × 720), las cámaras van en los dos sentidos y nadie toma una cámara por una pantalla.

## Con mala red

Tres personas, la primera en «3G mala» (200 kbps de subida, 150 ms, 3 % de pérdidas): su imagen se para y su voz sigue (49 paquetes por segundo, 1,3 % de voz inventada entre todas), las otras dos siguen a 640 × 360 y 24 por segundo entre ellas, nadie se cae, y al mejorar la red vuelve la imagen.

## No verificado

- Teléfonos y tabletas reales: Android, iPhone y iPad. En particular, si en iOS 27 la pantalla se sigue enviando cuando se pasa de Safari a otra app.
- Safari y Firefox en la llamada de grupo.
- Auriculares Bluetooth reales: aquí se corta el micrófono como lo hace el navegador.
- `next build`: el entorno no tiene memoria para compilar la app entera. Lo hace la integración continua.

## Cómo repetirlo

```bash
PEOPLE=4 node scripts/calls/group-engines.mjs
PEOPLE=3 ROAD=P5 node scripts/calls/group-engines.mjs
PEOPLE=3 OLD=/ruta/a/otra/copia node scripts/calls/group-engines.mjs
PEOPLE=6 DEAD=1 DELAY=600 node scripts/calls/group-roads.mjs
WHAT=return PEOPLE=4 DELAY=300 node scripts/calls/group-roads.mjs
npx vitest run test/unit/calls
```
