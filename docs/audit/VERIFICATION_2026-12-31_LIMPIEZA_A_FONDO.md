# Verificación, 31 de diciembre de 2026: la limpieza a fondo

Pedida por el operador. Primera pasada de `docs/plan/PROMPT_LIMPIEZA_Y_RENDIMIENTO.md`, sobre `0e400c3` y puesta al día con `9728542` y `29162eb`. Revisión interna. Sin transacciones, sin tocar producción, claves, derivación de cuentas, textos legales, `engine/`, `lib/wire/` ni la private wallet.

## Qué cambia para la gente

- **Quien usa la app en español, alemán, ruso o chino baja un 11 % menos de textos la primera vez:** entre 18 y 20 KB menos, comprimido.
- Nada más. Las páginas pesan lo mismo, porque lo que se ha quitado no llegaba al navegador.

## Qué cambia en el proyecto

| Qué | Antes | Después | Cómo se comprueba |
|---|---|---|---|
| Ficheros | | 81 menos, unas 20.000 líneas | `git diff --shortstat` |
| Ficheros de la app a los que no llega nada y nadie explica | 5, y otros 8 que quedaron solos al quitarlos | 0 | `node scripts/cleanup/reach.mjs` |
| Funciones, constantes y tipos exportados que nadie usaba | | 86 menos | Tipos y pruebas |
| Textos traducidos que ninguna pantalla usa | 7.914 por idioma | 7.028 | `test/unit/i18n` |
| Paquetes instalados | 2.193 | 2.095, y 130 MB menos | `package-lock.json`: ninguna versión cambia y no entra ninguno |
| Reglas de estilo | 673 KB | 660 KB | Compilación |
| Direcciones de fuera que nombra el código | 124 | 109 | `node scripts/soberania/dependencias.mjs`. Se van Infura, GetBlock, 1RPC, CryptoLogos y once más |
| Nombres sin sentido en `.railwayignore` y `.dockerignore` | 106 | 0 | `nothing-left-over.test.ts` |

Entre lo borrado había un script que llenaba un foro con mensajes de instituciones inventadas y otro que desplegaba un producto anterior.

## Lo que se corrige de paso

| Id | Qué pasaba | Ahora |
|---|---|---|
| LIM-1 | `SECURITY.md` ponía como prueba dos ficheros que la app no usa: `constant-time.ts` y `zeroize.ts` | Señala el código que lo hace, y una prueba impide que vuelva a citar código que no corre |
| LIM-2 | La prueba «la firma se borra de la memoria» no lo comprobaba: solo miraba que las claves salieran bien | Hay otra que ve los 65 bytes a cero (`test/key_custody.test.ts`, P5.2b) |
| LIM-3 | `docs/BUG_BOUNTY.md` ofrecía cuatro rutas que ya no existen | Señala las de hoy |
| LIM-4 | `perf/deps-candidates.json` daba `pg` por prescindible. Sin él no corren las migraciones al arrancar | Sale como necesario, con una prueba |
| LIM-5 | `docs/cleanup` hablaba de una carpeta `ios/`, de Fastlane y de unos manifiestos de Kubernetes que no existen | Fuera |

## Qué se ha comprobado

| Qué | Resultado |
|---|---|
| La batería entera antes, sobre `0e400c3` | 9.527 pasan, 144 se saltan |
| La batería entera después | 9.574 pasan, ninguna falla y 147 se saltan (sobre `9728542`). Al traer lo fusionado después, tipos y 206 ficheros de pruebas otra vez, sin fallos |
| Tipos, lint, patrones, textos, marca, licencias, artefactos y superficies protegidas | 0 fallos |
| Compilación de producción | Compila. Las 13 páginas con tope lo cumplen |
| `scripts/ops/starts.mjs`: la app arranca y su verificador de ZKPassport carga con 98 paquetes menos | Sí |
| 18 páginas públicas, antes y después, a 390 y a 1.280 píxeles | Idénticas punto por punto, menos lo que cambia solo: el juego de `/play`, y los relojes de `/protocol`, `/beta` y `/status`. Ningún error nuevo de JavaScript |

**Por qué bajan las pruebas.** Salen 18: 17 de `messageEnvelope.ts`, que ninguna ruta usaba, y una que comprobaba un limitador sin uso y pasaba aunque fallara. Entran las nuevas. Ninguna prueba de código que siga vivo se ha quitado, saltado ni suavizado.

**Lo que las pruebas pararon.** La primera versión de esta limpieza quitaba de más: tocaba tres ficheros de la private wallet y borraba la hoja de fondos del chat y los puntos de «grabando». Están como estaban.

## Sin verificar

- Un móvil de verdad, y la app con sesión iniciada: aquí no hay motor de Prisma, así que no se ha entrado, escrito ni llamado. Lo pasa GitHub en el PR.
- La imagen de Docker. No cambia nada en el `Dockerfile`, pero instala 98 paquetes menos.
- `EXECUTION_LEDGER.md` no se ha tocado: lo tienen abierto otros PR y chocaría con ellos.
