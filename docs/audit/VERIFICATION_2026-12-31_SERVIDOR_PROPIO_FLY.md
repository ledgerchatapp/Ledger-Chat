# Verificación: servidor propio en un contenedor, y lo que dio la investigación

31 de diciembre de 2026. Rama `claude/selfhost-2`. El porqué de cada idea y sus fuentes: `docs/plan/PROMPT_SERVIDOR_PROPIO_CIENCIA.md`. Medido en una máquina de 2 procesadores y 8 GB, salvo donde se dice otra cosa.

## Antes y ahora

| | Antes (#1054) | Ahora | Cómo se midió |
|---|---|---|---|
| Volver tras una versión nueva | 1.026 KB | 168 KB | Lo que sale por la red del servidor al abrir `/connect` con Chrome 159 y su worker. Es el peor caso: cambian todos los archivos |
| De eso, código | 856 KB | 11,5 KB | 61 archivos, los 61 como diferencia, ningún error |
| Dos versiones corrientes | 511 KB | 18 KB | 237 archivos de 875 cambiados entre dos versiones reales |
| 1 MB con 1 de cada 100 paquetes perdidos | 2,97 s | 1,11 s | Chrome, HTTP/2, 80 ms y 10 Mbit/s emulados, mitad de 9 veces |
| 1 MB con 2 de cada 100 | 9,91 s | 2,08 s | Lo mismo con 120 ms y 5 Mbit/s |
| Primera visita a `/connect` | 146.522 bytes | 144.760 bytes | `scripts/perf/bundle-budget.mjs`. El límite, 146.520, no se toca |
| Puertos abiertos para llamadas | 16.385 | 1 | Llamada real entre dos navegadores: 73 y 72 paquetes |
| Segunda copia de 304 MB | 303 MB en 8,5 s | 0,7 MB nuevos en 1,8 s | Contenedor único, con 300 MB de archivos |
| Cada cuánto se copia | cada noche | cada 15 minutos | Solo en el contenedor único |
| Fuera durante una actualización | 0 de 370 | 0 de 411 | `scripts/selfhost/measure.mjs --gap`, edición por piezas |

## Las redes, enteras

Mitad de 9 veces, en segundos, 150 KB / 1 MB, con Chrome.

| Red emulada | HTTP/2 de antes | HTTP/2 con BBR | HTTP/3 |
|---|---|---|---|
| Fibra: 20 ms, 100 Mbit/s | 0,09 / 0,17 | 0,09 / 0,16 | 0,07 / 0,15 |
| 4G buena: 60 ms, 20 Mbit/s, 0,1 % | 0,27 / 0,64 | 0,25 / 0,61 | 0,20 / 0,56 |
| 80 ms, 10 Mbit/s, 1 % | 0,50 / 2,97 | 0,37 / 1,11 | 0,31 / 2,32 |
| 120 ms, 5 Mbit/s, 2 % | 1,01 / 9,91 | 0,60 / 2,08 | 0,54 / 6,42 |

HTTP/3 no usa el envío del sistema y sigue como estaba: es mejor para lo pequeño y peor para lo grande cuando se pierden paquetes. Fuera del navegador, con archivos sueltos en redes limpias, BBR tardó entre un 2 y un 6 % más. La pérdida emulada es al azar; en la calle viene a rachas.

## El contenedor único

`test/selfhost/one.sh`, 23 de 23 en esta máquina: contesta desde cero (8,4 s), da el enlace de la primera cuenta, mueren siete piezas de una en una y vuelven en 2 s o menos, se cuelgan cuatro a la vez y se cambian en 121 s, la copia va donde se le dijo, la segunda ocupa lo nuevo, se pierde la máquina con su disco y otra sigue desde las copias en 10 s con la misma gente y los mismos archivos, con otra llave no se abre nada, y al parar para en orden. Dos personas en el navegador: 13 de 13, con llamada. Memoria: 427 MiB.

Con las imágenes públicas, en GitHub: 1,35 GB, y dos personas 13 de 13, con llamada (88 y 84 paquetes). Una vez arrancó en 14,0 s y otra en 20,3 s.

## Fallos encontrados y corregidos

1. **De #1054, ya en `main`: detrás de otro proxy, un visitante podía inventarse su dirección.** La puerta leía `X-Forwarded-For` desde el principio, que es lo que escribe quien entra, y así se saltaba los límites por dirección. Ahora la lee desde el final. Comprobado con la misma petición: antes contaba `1.2.3.4`, ahora `203.0.113.9`. No afecta a ledgerchat.org ni a los modos `public` y `lan`.
2. **De #1054: `/connect` pesaba 2 bytes más de lo permitido en GitHub**, y ese control habría fallado en cada PR.
3. En el contenedor único, antes de publicarse: la copia a mano se quedaba en el mismo disco aunque se dijera otro sitio; una pieza colgada parecía viva porque el sistema seguía aceptando conexiones; y las redirecciones llevaban a `localhost`.

El control «Several devices» falló una vez en #1054 porque la red de mensajes externa no contestó desde GitHub; el commit anterior, con el mismo código, había pasado.

## Actualizar un servidor ya instalado

Instalada la versión de `main` (#1054) y actualizada a esta: funciona, y la puerta se cambia una vez, con 1,4 s cerrada y 7 peticiones de 564 rechazadas. En la primera prueba fueron 12,1 s y 235; se corrigió. La actualización siguiente: 0 de 426.

## Lo que se dejó fuera

- Ajustes de memoria de Node.js: sin diferencia fuera del ruido.
- Relleno de tamaños (Padmé): pide dos versiones seguidas.
- Quitar HTTP/3: ganaría en archivos grandes con mala red y perdería en todo lo pequeño.
- Copias por partes en la edición por piezas: sigue con la de cada noche.

## Sin verificar

- **fly.io de verdad.** La orden está probada contra un `fly` falso (6 pruebas). No se ha creado nada: cuesta unos 17 $ al mes y es la cuenta del operador. Queda por ver allí que UDP conteste desde la dirección correcta.
- Las diferencias con un certificado público. Chrome solo las usa con uno; en la prueba, con certificado propio, se le quitó esa exigencia. En una red sin internet (`lan`) se baja todo entero, como antes. Safari y Firefox: sin probar.
- Un servidor alquilado, un móvil real y las imágenes publicadas.
- Auditoría externa: ninguna.
