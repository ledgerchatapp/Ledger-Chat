# La imagen ligera de ledgerchat.org

Escrito el 31-12-2026. Estado: **lista y apagada.** Nada cambia hasta que se ponga la variable.

La imagen de producción lleva hoy todo lo que hace falta para construir la app y para probarla. La ligera lleva solo lo que corre: `scripts/deploy/slim.mjs` dice qué se queda y por qué. Las páginas, `public/`, las migraciones y `scripts/` son los mismos en las dos.

Medido en GitHub el 31-12-2026, con las dos imágenes construidas:

| | Entera | Ligera |
|---|---:|---:|
| Carpeta de la app | 4.070 MB | 1.380 MB |
| De ella, paquetes | 3.711 MB | 1.021 MB |
| Lo que descarga una máquina | 1.304 MB | 546 MB |

## Encenderla

1. Un día tranquilo, con el último despliegue sano: `node scripts/ops/smoke.mjs https://ledgerchat.org`.
2. En GitHub → **Actions** → **Production image** → **Run workflow** sobre `main`, y esperar al verde. Construye las dos imágenes, las enciende con una base de datos cada una y comprueba que contestan lo mismo. Sin ese verde no se enciende.
3. Railway → el servicio de la app → **Variables** → `LEDGER_IMAGE` = `slim`. Railway publica solo.
4. Si a la imagen le falta un paquete, la publicación se para y sigue sirviendo la versión anterior. El registro lo dice con una línea que empieza por `FAIL`.
5. Cuando diga *Active*, otra vez el primer paso. Después, a mano: entrar, mandar un mensaje, y un pago pequeño si la beta está abierta.

El servicio de la limpieza diaria (`railway.purge.toml`) usa el mismo `Dockerfile`. Puede llevar la misma variable o seguir como está.

## Apagarla

Quitar `LEDGER_IMAGE` y volver a desplegar. Con prisa: Railway → **Deployments** → el anterior → **Rollback** ([`rollback.md`](rollback.md)). La base de datos no se toca en ningún caso.

## Si un programa nuestro no encuentra un paquete dentro de la imagen

Los que corren junto al servidor están en la lista `PROGRAMS` de `scripts/deploy/slim.mjs`. Uno nuevo se añade ahí.
