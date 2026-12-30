# Verificación, 30 de diciembre de 2026: las páginas públicas en una dirección propia por idioma

Revisión interna. **No es una auditoría externa.** Rama `claude/seo-f03-idiomas`, sobre `claude/seo-f01-indexacion`.

## Lo comprobado

- `node scripts/seo/crawl.mjs` sobre la app construida: 250 páginas, 266 direcciones enlazadas, sin fallos. Cada una responde 200 sin cookie ni idioma de navegador, en el idioma que dice su dirección, con canonical propio, y nombra a las mismas páginas que la nombran a ella (`hreflang`).
- En Chrome, `/es`, `/es/docs/overview`, `/zh/trust`, `/de/guess` y `/join/ABC`: sin errores de consola y sin una sola petición a otro sitio. El menú de la documentación sigue en español al pasar de página, y el selector de idioma lleva de `/es` a `/de`.
- `npx vitest run test/unit/seo` y las suites tocadas. Fallan solo las que necesitan el motor de Prisma, que este equipo no puede bajar.

## Lo que se encontró por el camino

En la primera versión, `/es/…` arrancaba la librería de las wallets, que al arrancar llama a su fabricante; `/trust` no lo hace. La lista de páginas sin ella se comparaba con la dirección tal cual, idioma incluido. Corregido en `lib/routing/publicPages.ts`, con su test.

## Lo que no está comprobado

- Los títulos y descripciones nuevos (nueve por idioma), por una persona nativa.
- Un teléfono real, Safari y Firefox, y producción.
- Que Google los indexe: tarda semanas y no depende solo de esto.
