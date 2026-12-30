# Estado del plan de SEO, GEO y lanzamiento

Orden completa: `docs/plan/PROMPT_SEO_GEO_LEDGER_CHAT.md`. Este archivo dice por dónde va. Se actualiza una vez, al cerrar cada sesión.

 claude/seo-f03-idiomas
**Hechas en código:** fases 1 y 2 (`claude/seo-f01-indexacion`) y 3 (`claude/seo-f03-idiomas`). **Siguiente:** fase 4 (velocidad de las páginas de lectura) y fase 6 (mapa de demanda) antes de escribir ninguna página nueva.
=======
**Fase activa:** 1 y 2 en este PR (`claude/seo-f01-indexacion`). Siguiente: Fase 3, idiomas con URL propia.
 main

| Hallazgo | Estado al 30 dic 2026 |
|---|---|
| H1 canonical heredado de la portada | Resuelto. El layout ya no da canonical; cada página da el suyo |
| H2 `/chat` indexable | Resuelto. `X-Robots-Tag: noindex, nofollow` en todas las páginas de la app |
| H3 sin 404 reales | Resuelto. Una dirección sin página responde 404 |
| H4 listas de rutas | Mitigado. `lib/seo/routes.ts` es la lista única y un test compara con `app/`. Las listas del middleware y del geobloqueo siguen aparte |
| H5 invitaciones | Resuelto para quien entra desde un país abierto. Desde un país de la lista cerrada `/join` sigue respondiendo 451 (D2) |
 claude/seo-f03-idiomas
| H6 idiomas sin URL | Resuelto. `/es`, `/de`, `/ru` y `/zh` con `hreflang` y sitemap (`lib/seo/languages.ts`). Portugués no existe todavía |

| H6 idiomas sin URL | Pendiente, Fase 3 |
 main
| H7 geobloqueo en producción | No verificado: hace falta el valor de `GEOBLOCK_*` en Railway |
| H8 dos entidades | Resuelto. Mismo `@id` |
| H9 Lighthouse | CI rastrea ahora todas las páginas públicas y guarda los informes |
| H10–H16 | Pendientes, en su fase |

| Decisión | Estado |
|---|---|
| D1 empujón antes o después del cambio de red | Abierta |
| D2 EE. UU. solo con chat | Abierta, con abogado |
| D3 vista previa de una comunidad privada | Aplicada la opción prudente: no dice nada de ella |
 claude/seo-f03-idiomas
| D4 idiomas | Aplicada en parte: las URL sin prefijo siguen respondiendo en el idioma de quien pregunta. Falta decidir `pt-BR` |

| D4 idiomas | Abierta en lo visible: las URL sin prefijo siguen como estaban |
 main
| D5 IA y contenido público | Aplicada: pueden leerlo |
| D6 contadores de embudo | Abierta (texto de privacidad, OD-8) |
| D7 presupuesto de anuncios | Abierta: cero |
| D8 Issues y Discussions en GitHub | Abierta |

**Solo puede hacerlo el operador:** alta de la propiedad de dominio en Search Console (por DNS) y en Bing, envío de `https://ledgerchat.org/sitemap.xml` en las dos, y comprobar en Cloudflare que no están bloqueados los bots de IA.

**Comprobar lo publicado:** `node scripts/seo/crawl.mjs https://ledgerchat.org`
