# Verificación: el servidor propio, optimizado (31-12-2026)

Pedido por el operador: «optimiza absolutamente todo nuestro self host». Sigue `docs/plan/PROMPT_SERVIDOR_PROPIO_OPTIMO.md`. Continúa `docs/audit/VERIFICATION_2026-12-31_SERVIDOR_PROPIO.md`. Revisión interna.

**En una frase:** ya no se compila en casa de nadie, la app pesa una octava parte, y se puede cambiar de versión, reiniciar o romper sin que nadie se quede fuera.

## Antes y ahora

| | Antes | Ahora | Meta |
|---|---|---|---|
| Instalar, en GitHub | 11 min 3 s, compilando en cada servidor | **35 s, con las imágenes a mano** | Menos de 2 min |
| Lo mismo, en la máquina de pruebas | 34 s, sin contar compilar | **26 s** | |
| Memoria para instalar | 8 GB | 2 GB, si hay imágenes publicadas | 2 GB |
| Imagen de la app | 6,5 GB, en la máquina de pruebas | **724 MB** en GitHub (775 en `arm64`) | Menos de 1 GB |
| Rechazados al reiniciar la app | 106 de 288 | **0** | 0 |
| Rechazados con una versión rota que cambia las tablas | Sin medir | **0 de 323**. La espera más larga, 5,4 s | 0 |
| Lo que baja la primera visita | 972 KB | **794 KB** | Menos de 800 |
| El archivo mayor, por segundo | 73 | **1.992** | Más de 1.000 |
| Memoria de la app tras medir | 648 MB | **370 MB** | Menos de 450 |
| Volver de una máquina perdida | 41 s | **15 s** | |
| Una parte colgada | Nadie se entera | Se levanta sola en menos de un minuto, probado con tres | Sola |
| Imágenes viejas tras actualizar | Se quedan todas | 0 | No crece |
| Páginas por segundo (`/connect`) | 55 | 53 | |

Lo que no dice otra cosa, en la misma máquina de 2 procesadores y 8 GB, con `scripts/selfhost/measure.mjs`. La última fila no mejoró: el tiempo se va en Next.js y no hay un sitio que quitar.

## Cómo

- **Una compilación para todos.** La app se hace para `this-server.invalid`, que no puede existir, y al instalar se escribe la dirección de cada uno (`scripts/selfhost/stamp.mjs`). Se niega si queda un resto o si ya era de alguien.
- **Solo lo que se usa** (`scripts/selfhost/pack.mjs`): lo que Next.js dice que necesita cada página, y nuestros programas con lo que piden.
- **Los archivos los da la puerta,** comprimidos con Brotli de antemano. Guarda los de la versión anterior.
- **Dos a la vez y luego una** (`roll`, en `selfhost/ledgerchat`): la nueva arranca al lado y la vieja se va cuando la nueva contesta.
- **Memoria según la máquina,** con un tope para la app.
- **`watch`** levanta lo caído y lo colgado, y avisa una vez de cada cosa.

## Lo que encontraron las medidas

| Fallo | Qué habría pasado |
|---|---|
| Caddy contesta 206 en vez de 200 a un archivo comprimido de antemano | El trabajador de la app no guarda trozos: sin conexión, nada |
| `restart app` decía que había fallado aunque fuera bien | Miraba demasiado pronto |
| El relay tardaba 30 s en darse por sano | Medio minuto más en cada instalación |
| Instalar sobre los datos de otro servidor sin sus secretos | Se quedaba esperando. Ahora lo dice, y qué hacer |
| Una versión nueva de los ajustes de la puerta no se leía | Montaba el archivo, y al cambiarlo seguía con el viejo |

## Comprobado con el código nuevo

- `test/selfhost/live.test.ts`: 11 de 11. `scripts/selfhost/two-people.mjs`: 13 de 13, con archivo y llamada. `test/unit/selfhost`: 41 de 41.
- **En GitHub, desde las imágenes públicas, con el motor en WebAssembly y coturn de verdad, en `amd64` y en `arm64`:** el flujo entero, sobre `431455a` (ejecución 52925617735). Incluye las metas como condición, una versión rota con 0 rechazados de 370, y una parte colgada que se levanta sola. Compilar las imágenes, que se hace una vez, tardó 16 y 13 minutos.

## Sin verificar

- **Las imágenes ya hechas.** El flujo que las publica (`selfhost-images.yml`) está escrito y no se ha lanzado: es decisión del operador. Hasta entonces, instalar compila una vez.
- Una máquina de 2 GB de verdad. En uso, todo junto ocupa unos 900 MB, y durante un cambio de versión hay dos apps a la vez: si no cabe, cambia una por otra, como antes.
- Muchas personas a la vez, un servidor en internet y un móvil de verdad.
- La procedencia de las imágenes va con ellas, y no lleva firma aparte.

## Para el operador

1. Lanzar «Images of a server of one's own» después de fusionar, y hacer públicos los cuatro paquetes en GitHub. Antes, el nombre: `TRADEMARKS.md` sigue sin permitirlo.
2. Lo pendiente de la primera vuelta: la tarjeta de identidad y las páginas legales.
