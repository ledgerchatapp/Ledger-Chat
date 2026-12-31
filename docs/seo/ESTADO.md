# Estado del plan de SEO, GEO y lanzamiento

Orden completa: `docs/plan/PROMPT_SEO_GEO_LEDGER_CHAT.md`. Este archivo dice por dónde va. Se actualiza una vez, al cerrar cada sesión.

**Hechas en código:** fases 1 y 2 (`claude/seo-f01-indexacion`), 3 (`claude/seo-f03-idiomas`), 6, 7 y parte de la 4, la 5 y la 8 (`claude/seo-f07-paginas`, 31 dic 2026). **Siguiente:** el resto de la fase 4 (la documentación pasó de 251 a 157 KB al quitar del menú el texto de todas las páginas; falta sacarla del armazón de la app, y sus enlaces a `/chat` tienen que ser entonces cargas completas), y la fase 9.

## Las páginas que responden a una búsqueda (31 dic 2026)

- `/compare` y seis comparativas; `/guides` y cinco guías. En inglés y en español: 26 direcciones. No están en alemán, ruso ni chino a propósito: una página de consejos que nadie de esa lengua ha leído vale menos que ninguna.
- Los datos de las otras apps viven en `lib/seo/compare.ts`, cada uno con su fuente y el día en que se leyó. Los textos, en `lib/seo/pages/`. Para añadir una página basta con añadirla ahí: el sitemap, el feed, los idiomas y las rutas salen solos, y el test pide además su línea en `public/llms.txt`.
- **Releer los datos cada 90 días.** `scripts/seo/facts-age.mjs` lo recuerda los lunes (`expiries.yml`). Lo que más se mueve: el alta sin teléfono de Signal (en Android desde otoño; en iPhone, anunciada), los nombres de usuario de WhatsApp y la comprobación de edad de Discord.
- Una página nueva sobre otra app lleva siempre en qué es mejor la otra y en qué va por detrás Ledger Chat. Cuando haya auditoría externa o app publicada, se cambia `BEHIND`.

| Hallazgo | Estado al 30 dic 2026 |
|---|---|
| H1 canonical heredado de la portada | Resuelto. El layout ya no da canonical; cada página da el suyo |
| H2 `/chat` indexable | Resuelto. `X-Robots-Tag: noindex, nofollow` en todas las páginas de la app |
| H3 sin 404 reales | Resuelto. Una dirección sin página responde 404 |
| H4 listas de rutas | Mitigado. `lib/seo/routes.ts` es la lista única y un test compara con `app/`. Las listas del middleware y del geobloqueo siguen aparte |
| H5 invitaciones | Resuelto para quien entra desde un país abierto. Desde un país de la lista cerrada `/join` sigue respondiendo 451 (D2) |
| H6 idiomas sin URL | Resuelto. `/es`, `/de`, `/ru` y `/zh` con `hreflang` y sitemap (`lib/seo/languages.ts`). Portugués no existe todavía |
| H7 geobloqueo en producción | No verificado: hace falta el valor de `GEOBLOCK_*` en Railway |
| H8 dos entidades | Resuelto. Mismo `@id` |
| H9 Lighthouse | CI rastrea ahora todas las páginas públicas y guarda los informes |
| H10–H16 | Pendientes, en su fase |

| Decisión | Estado |
|---|---|
| D1 empujón antes o después del cambio de red | Abierta |
| D2 EE. UU. solo con chat | Abierta, con abogado |
| D3 vista previa de una comunidad privada | Aplicada la opción prudente: no dice nada de ella |
| D4 idiomas | Aplicada en parte: las URL sin prefijo siguen respondiendo en el idioma de quien pregunta. Falta decidir `pt-BR` |
| D5 IA y contenido público | Aplicada: pueden leerlo |
| D6 contadores de embudo | Abierta (texto de privacidad, OD-8) |
| D7 presupuesto de anuncios | Abierta: cero |
| D8 Issues y Discussions en GitHub | Abierta |

**Solo puede hacerlo el operador:** alta de la propiedad de dominio en Search Console (por DNS) y en Bing, envío de `https://ledgerchat.org/sitemap.xml` en las dos, y comprobar en Cloudflare que no están bloqueados los bots de IA.

**Comprobar lo publicado:** `node scripts/seo/crawl.mjs https://ledgerchat.org`

**Avisar a los buscadores de IndexNow** (Bing, Yandex, Naver, Seznam, Yep): sale solo después de cada despliegue, con las páginas cuyo `lastmod` es de los últimos tres días. La primera vez, y una sola, a mano y con todas: `node scripts/seo/indexnow.mjs https://ledgerchat.org --all`. Google no participa: lee el sitemap.
