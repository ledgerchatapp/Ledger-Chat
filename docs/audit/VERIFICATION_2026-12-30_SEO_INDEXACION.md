# Verificación, 30 de diciembre de 2026: lo que un buscador recibe de cada página

Revisión interna. **No es una auditoría externa.** Rama `claude/seo-f01-indexacion`, sobre `a9dfcc6`.

## Lo que había en producción ese día

| Fallo | Cómo se vio |
|---|---|
| 46 de las 51 direcciones del sitemap decían ser una copia de la portada | `/docs/security-model` respondía con canonical `https://ledgerchat.org` |
| `/chat` y `/connect` se podían indexar | `index, follow`; `robots.txt` prohibía `/chat/`, que no es `/chat` |
| Una dirección inventada respondía con la entrada, y un 200 | `/compare/whatsapp` mostraba «Sign in to Ledger Chat» |
| Una invitación a una comunidad abría la entrada, también para el programa que dibuja la vista previa | `/join/ABCDEF`, lo mismo |
| La imagen de la invitación no existía, y su vista previa habría dicho el nombre de una comunidad privada | `og-community.png` no está en `public/` |

## Lo comprobado

- `npx vitest run test/unit/seo`: 24 de 24. Los rastreadores se prueban también desde Estados Unidos, que está en la lista cerrada por defecto.
- `test/unit` entero: 8.336 pasan. Fallan los mismos 13 ficheros que sin este cambio, porque este equipo no puede bajar el motor de Prisma. En GitHub sí corren.
- `next build` y `next start` en una copia con una base de datos de mentira; `node scripts/seo/crawl.mjs`: 58 páginas y 79 direcciones enlazadas. Encontró un título repetido (`/how-it-works` y `/docs/guide`), corregido.
- `check:copy`, `check:patterns`, `check:brand`: pasan.

## Lo que no está comprobado

- Producción después de este cambio, y Search Console: Google tarda días o semanas en volver a leer las páginas.
- La vista previa de una invitación en X, WhatsApp y Telegram, y el camino entero en un teléfono real.
- El valor de `GEOBLOCK_RESTRICTED_COUNTRIES` en producción. Si es el de por defecto, `/join` responde 451 desde Estados Unidos, y los programas de vista previa que lean desde allí no dibujan la tarjeta.
- Las traducciones de dos textos nuevos al alemán, ruso y chino, por una persona nativa.
