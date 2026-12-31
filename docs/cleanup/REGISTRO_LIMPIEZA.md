# Registro de limpieza y rendimiento

Programa: `docs/plan/PROMPT_LIMPIEZA_Y_RENDIMIENTO.md`. Primera pasada: 31 de diciembre de 2026, sobre `9728542`. Informe: `docs/audit/VERIFICATION_2026-12-31_LIMPIEZA_A_FONDO.md`.

**Fusionado por el operador el 31 de diciembre:** #1077 (limpieza) y #1078 (escáner). La comprobación de después del despliegue pasó sobre `e4e039dd`.

**Ventana actual: A.** Lo que quede se fusiona cuando la apertura del 1 de enero lleve 48 horas estable, o va apagado detrás de una variable.

| Lote | Qué | Antes | Después | Estado |
|---|---|---|---|---|
| F0 | Pruebas y compilación de partida | 9.527 pasan | | Hecho. Faltan `perf/baseline.json` y `perf/bundle.json` |
| F1-A, F1-B | Ficheros que nadie usa, y los que quedaron solos al quitarlos | 5 y los que arrastraban | 1, con su motivo | Hecho |
| F1-C | `glass-lens.tsx` | | | Se queda: es parte de un paquete copiado entero (`VENDORED.json`) |
| F1-D | Scripts que nadie llama | | 6 menos | Hecho. `grant-premium.ts` espera a L-4 |
| F1-E | Funciones, constantes y tipos exportados sin uso | | 86 menos | Hecho, menos en las zonas protegidas |
| F1-F | Textos traducidos que ninguna pantalla usa | 7.914 por idioma | 7.028 | Hecho |
| F1-G | Reglas de estilo sin uso | 673 KB | 660 KB | Hecho |
| F2-1 | `deps-audit.mjs` contaba `pg` como prescindible | Sí | No, con una prueba | Hecho |
| F2-3 | Paquetes que nadie importa | 2.193 en el lockfile | 2.095 | Hecho. Ninguna versión cambia |
| F2-4 | Paquetes que viajan a producción | 3.051 MB | 733 MB | Hecho y **apagado**: `docs/runbooks/imagen-ligera.md`. Se enciende con `LEDGER_IMAGE=slim` |
| F2-5 | `.railwayignore` y `.dockerignore` | 106 nombres de ficheros que no existen | 0 | Hecho |
| F3-A | `/scan` | 228,5 KB | 127,4 KB | Hecho, #1078 |
| F3-A | `/nearby` y `/direct` | 233 y 186 KB | Igual, y ya con tope | **No se parten.** Tienen que abrirse sin internet, y `public/sw.js` guarda los trozos que nombra la página: uno que llegara después no estaría |
| F4-A | Consultas a la base de datos | 107 `findMany` y todos los `count`, `updateMany` y `deleteMany`, contra los índices | Sin cambios | Hecho. Las rutas de uso diario tienen índice y límite. Sin índice solo quedan las del operador, las de contar cuentas y las de borrar una cuenta |
| F5-3 | `docs/cleanup` con cuatro páginas falsas | 4 | 0 | Hecho |
| F5-4 | `docs/archive/legacy_*` y sus migraciones sueltas | 55 ficheros | 0 | Hecho. Siguen en la historia de git |
| F5-6 | Ramas ya fusionadas | 765 de 991 | | Lista entregada al operador |
| F8-1, F8-2 | Que no vuelva | | `scripts/cleanup/reach.mjs` y `test/unit/ops/nothing-left-over.test.ts` | Hecho |

## No se toca, y por qué

Los 30 ficheros apagados, cada uno con su motivo: `scripts/cleanup/reach-allow.json`. Además:

| Qué | Qué lo salvó |
|---|---|
| La private wallet (`components/zk/wallet`, `ZkWalletPanel.tsx`) | Superficie protegida: `test/unit/design/protected-surfaces.test.ts` |
| `lib/security/encryption.ts` | Es lo único que sabe leer lo cifrado con `PII_ENCRYPTION_KEY` |
| `CookieContext.tsx`, `WallpaperPickerSheet.tsx`, `LdToast`, los puntos de «grabando» | Diseños hechos o previstos que todavía no se ven (fichas 219 y 227, `docs/design/NORMA.md`) |
| `lib/aztec/agreements.ts` y todo `lib/aztec` | Acuerdos apagados en Alpha, no muertos |

## Dudas para el operador

| Id | Pregunta | Recomendación |
|---|---|---|
| L-1 | ¿Se borran las ramas ya fusionadas? | Sí, las que no se han movido desde el 30 de diciembre y no son de Railway |
| L-2 | ¿Cuántas filas tienen en producción las 14 tablas sin uso? | Contarlas antes de decidir |
| L-3 | `@capacitor/*` hasta que empiece la app de iPhone | Quitarlo y volver a ponerlo ese día |
| L-4 | Stripe, las colas de suscripciones y `scripts/grant-premium.ts` | Dejarlos si va a haber plan de pago |
| L-7 | ¿Queda algo cifrado con `PII_ENCRYPTION_KEY`? | Si no hay filas, retirar `lib/security/encryption.ts` y la variable |
| L-8 | `constant-time.ts` y `zeroize.ts`: solo los usan pruebas | Usar el primero donde hoy se llama a `timingSafeEqual`, y retirar el segundo |
